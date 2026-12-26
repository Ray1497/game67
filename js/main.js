import { GAME_URLS, GAME_NAMES, AVATARS, THEMES, BADGES, DAILY_QUESTS, getTitleByLevel, calcUserLevel, escapeHtml } from './config.js?v=6';
import { safeGetStorage, safeSetStorage, safeRemoveStorage, cleanUser, hashPass, fbGet, fbPut, fbPost, pingOnline } from './api.js?v=6';
import { loadFriendRequests, loadFriendsList, sendFriendRequest, pollInvites } from './friends.js?v=6';
import { loadChatMessages, sendChatMessage } from './chat.js?v=6';

let currentUser = safeGetStorage('hub_user', '');
let currentTheme = safeGetStorage('hub_theme', 'cyber');
let lastCloudData = null;
let selectedAvatar = '🎮';
let currentRankSort = 'totalXp';
let cachedReqs = [];
let cachedInvites = [];
let weeklyChamps = { overall: '', rhythm: '' };

function applyTheme(id) {
  currentTheme = id || 'cyber';
  document.body.dataset.theme = currentTheme;
  safeSetStorage('hub_theme', currentTheme);
}
applyTheme(currentTheme);

function getTodayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatShortTime(ts) {
  if (!ts) return '';
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 60) return '剛剛';
  if (diff < 3600) return `${Math.floor(diff / 60)}分前`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}時前`;
  return `${Math.floor(diff / 86400)}天前`;
}

async function pushActivity(text) {
  try {
    await fbPost('hub_feed', { text, at: Date.now() });
    if (document.getElementById('hubTab').classList.contains('active')) loadActivityFeed();
  } catch {}
}

async function loadActivityFeed() {
  const el = document.getElementById('activityFeed');
  if (!el) return;
  try {
    const data = await fbGet('hub_feed');
    if (!data) {
      el.innerHTML = '<div class="empty-msg">尚無近期動態，快來搶下第一個里程碑！</div>';
      return;
    }
    const items = Object.values(data)
      .filter(x => x && x.text)
      .sort((a, b) => (b.at || 0) - (a.at || 0))
      .slice(0, 12);
    el.innerHTML = items.map(x => `
      <div class="feed-row">
        <span>${escapeHtml(x.text)}</span>
        <span class="feed-time">${formatShortTime(x.at)}</span>
      </div>
    `).join('');
  } catch {
    el.innerHTML = '<div class="empty-msg">動態載入失敗</div>';
  }
}

async function loadWeeklyChamps() {
  try {
    const all = await fbGet('hub_users');
    if (!all) return;
    let bestXp = -1, bestXpUser = '';
    let bestFc = -1, bestFcUser = '';
    Object.entries(all).forEach(([name, d]) => {
      const xp = calcUserLevel(d).totalXp;
      const fc = Number(d?.rhythm?.fcCount || 0);
      if (xp > bestXp) { bestXp = xp; bestXpUser = name; }
      if (fc > bestFc && fc > 0) { bestFc = fc; bestFcUser = name; }
    });
    weeklyChamps = { overall: bestXpUser, rhythm: bestFcUser };
  } catch {}
}

function getChampTagHtml(name) {
  const tags = [];
  if (name && name === weeklyChamps.overall) tags.push('<span class="champ-pill">👑 本週霸主</span>');
  if (name && name === weeklyChamps.rhythm) tags.push('<span class="champ-pill">🎵 音遊王</span>');
  return tags.join(' ');
}

function openPkModal(friendName, friendData) {
  const myData = lastCloudData || {};
  const myLv = calcUserLevel(myData), fLv = calcUserLevel(friendData);
  const rows = [
    { label: '總經驗 XP', me: myLv.totalXp, f: fLv.totalXp },
    { label: '🎵 音遊 FC', me: Number(myData?.rhythm?.fcCount || 0), f: Number(friendData?.rhythm?.fcCount || 0) },
    { label: '🏎 賽車成就', me: Object.keys(myData?.drift?.achievements || {}).length, f: Object.keys(friendData?.drift?.achievements || {}).length },
    { label: '🔫 槍戰擊殺', me: Number(myData?.gun?.kills || 0), f: Number(friendData?.gun?.kills || 0) },
    { label: '🏆 槍戰勝場', me: Number(myData?.gun?.wins || 0), f: Number(friendData?.gun?.wins || 0) },
    { label: '🏐 排球勝場', me: Number(myData?.volleyball?.wins || 0), f: Number(friendData?.volleyball?.wins || 0) },
    { label: '🏐 排球總分', me: Number(myData?.volleyball?.points || 0), f: Number(friendData?.volleyball?.points || 0) }
  ];
  document.getElementById('pkTitle').textContent = `⚔️ ${currentUser} vs ${friendName}`;
  document.getElementById('pkContent').innerHTML = rows.map(r => `
    <div class="pk-row">
      <div class="pk-me ${r.me >= r.f ? 'pk-win' : 'pk-lose'}">${r.me} ${r.me > r.f ? '👑' : ''}</div>
      <div class="pk-label">${r.label}</div>
      <div class="pk-friend ${r.f >= r.me ? 'pk-win' : 'pk-lose'}">${r.f > r.me ? '👑' : ''} ${r.f}</div>
    </div>
  `).join('');
  document.getElementById('pkModal').style.display = 'flex';
}
document.getElementById('closePkBtn').addEventListener('click', () => {
  document.getElementById('pkModal').style.display = 'none';
});

async function broadcastAutoAnnouncement(msg) {
  try {
    await fbPut('hub_announcement', { text: msg, at: Date.now() });
    const bar = document.getElementById('announceBar');
    const textEl = document.getElementById('announceText');
    if (bar && textEl) { textEl.textContent = msg; bar.style.display = 'flex'; }
  } catch {}
}

async function loadAnnouncement() {
  const bar = document.getElementById('announceBar');
  const textEl = document.getElementById('announceText');
  try {
    const ann = await fbGet('hub_announcement');
    if (ann && typeof ann === 'string' && ann.trim()) {
      textEl.textContent = ann.trim(); bar.style.display = 'flex'; return;
    }
    if (ann && ann.text && (!ann.at || Date.now() - ann.at < 86400000)) {
      textEl.textContent = ann.text; bar.style.display = 'flex'; return;
    }
  } catch {}
  const day = new Date().getDay();
  textEl.textContent = (day === 5 || day === 6 || day === 0)
    ? '🔥 週末狂歡開跑！快到聊天室揪好友 PK 音遊、槍戰、排球與方塊世界！'
    : '💡 每天登入簽到 + 完成每日任務，輕鬆衝高等級！';
  bar.style.display = 'flex';
}

function getQuestState() {
  const today = getTodayStr();
  const q = lastCloudData?.dailyQuests;
  if (!q || q.date !== today) return { date: today, done: {}, claimed: {} };
  return { date: today, done: q.done || {}, claimed: q.claimed || {} };
}

async function markQuestDone(questId) {
  if (!currentUser || !lastCloudData) return;
  const qs = getQuestState();
  if (qs.done[questId]) return;
  qs.done[questId] = true;
  lastCloudData.dailyQuests = qs;
  await fbPut(`hub_users/${currentUser}/dailyQuests`, qs);
  if (document.getElementById('questTab').classList.contains('active')) renderQuestsAndBadges();
}

function getEquippedBadgeLabel(data) {
  const b = BADGES.find(x => x.id === data?.equippedBadge);
  return b ? `${b.icon} ${b.name}` : '';
}

function renderQuestsAndBadges() {
  const qList = document.getElementById('questList');
  const bGrid = document.getElementById('badgeGrid');
  if (!currentUser || !lastCloudData) {
    qList.innerHTML = '<div class="empty-msg">請先登入總站帳號以解鎖每日任務。</div>';
    bGrid.innerHTML = '<div class="empty-msg">請先登入總站帳號以查看徽章。</div>';
    return;
  }
  const qs = getQuestState();
  qList.innerHTML = DAILY_QUESTS.map(q => {
    const done = Boolean(qs.done[q.id]), claimed = Boolean(qs.claimed[q.id]);
    const btnText = claimed ? '已領取' : (done ? `領取 +${q.xp} XP` : '未完成');
    return `
      <div class="quest-row">
        <span>${done ? '✅' : '⬜'} ${escapeHtml(q.title)}</span>
        <button class="quest-btn" data-claim="${q.id}" ${(!done || claimed) ? 'disabled' : ''}>${btnText}</button>
      </div>
    `;
  }).join('');
  qList.querySelectorAll('[data-claim]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.claim;
      const q = DAILY_QUESTS.find(x => x.id === id);
      const curQs = getQuestState();
      if (!q || !curQs.done[id] || curQs.claimed[id]) return;
      curQs.claimed[id] = true;
      const newXp = Number(lastCloudData.xp || 0) + q.xp;
      lastCloudData.dailyQuests = curQs; lastCloudData.xp = newXp;
      await Promise.all([
        fbPut(`hub_users/${currentUser}/dailyQuests`, curQs),
        fbPut(`hub_users/${currentUser}/xp`, newXp)
      ]);
      pushActivity(`🎯 ${currentUser} 完成了每日任務「${q.title}」`);
      updateLinksAndUI(lastCloudData); renderQuestsAndBadges();
    });
  });

  bGrid.innerHTML = BADGES.map(b => {
    const unlocked = b.check(lastCloudData), equipped = lastCloudData.equippedBadge === b.id;
    return `
      <div class="badge-card ${unlocked ? 'unlocked' : ''} ${equipped ? 'equipped' : ''}" data-badge="${b.id}">
        <div class="b-icon">${b.icon}</div>
        <div class="b-name">${b.name}${equipped ? ' (配戴中)' : ''}</div>
        <div class="b-desc">${b.desc}</div>
      </div>
    `;
  }).join('');
  bGrid.querySelectorAll('.badge-card.unlocked').forEach(el => {
    el.addEventListener('click', async () => {
      const id = el.dataset.badge;
      lastCloudData.equippedBadge = id;
      await fbPut(`hub_users/${currentUser}/equippedBadge`, id);
      updateLinksAndUI(lastCloudData); renderQuestsAndBadges();
    });
  });
}

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-page').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.tab).classList.add('active');
    if (btn.dataset.tab === 'hubTab') loadActivityFeed();
    if (btn.dataset.tab === 'rankTab') { loadLeaderboard(); markQuestDone('visit_rank'); }
    if (btn.dataset.tab === 'chatTab') loadChatMessages(currentUser);
    if (btn.dataset.tab === 'socialTab') loadFriendsList(currentUser, showFriendMsg, openPkModal);
    if (btn.dataset.tab === 'questTab') renderQuestsAndBadges();
  });
});

function showFriendMsg(text, color = '#ffeb3b') {
  const el = document.getElementById('friendMsg');
  el.textContent = text; el.style.color = color;
}

function updateBellBadge() {
  const total = cachedReqs.length + cachedInvites.length;
  const badge = document.getElementById('bellBadge');
  badge.style.display = total > 0 ? 'inline-block' : 'none';
  badge.textContent = String(total);
}

const VOLLEYBALL_URL = GAME_URLS.volleyball || 'https://ray1497.github.io/volleyball-game/';
const MINECRAFT_URL = GAME_URLS.minecraft || 'https://ray1497.github.io/minecraft-game/';

function updateLinksAndUI(cloudData = null) {
  lastCloudData = cloudData;
  const statusEl = document.getElementById('accountStatus');
  const openBtn = document.getElementById('openAuthBtn');
  const logoutBtn = document.getElementById('logoutBtn');
  const checkinBtn = document.getElementById('checkinBtn');
  const profileBtn = document.getElementById('profileBtn');
  const guestThemeBtn = document.getElementById('guestThemeBtn');
  const bellBtn = document.getElementById('bellBtn');
  const xpWrap = document.getElementById('xpWrap');
  const bioBar = document.getElementById('bioBar');
  const rhythmLink = document.getElementById('rhythmLink');
  const driftLink = document.getElementById('driftLink');
  const gunLink = document.getElementById('gunLink');
  const volleyballLink = document.getElementById('volleyballLink');
  const minecraftLink = document.getElementById('minecraftLink');
  const rhythmStats = document.getElementById('rhythmCloudStats');
  const driftStats = document.getElementById('driftCloudStats');
  const gunStats = document.getElementById('gunCloudStats');
  const volleyballStats = document.getElementById('volleyballCloudStats');

  if (currentUser) {
    const d = cloudData?.drift || {}, g = cloudData?.gun || {}, r = cloudData?.rhythm || {};
    const v = cloudData?.volleyball || { wins: 0, matches: 0, points: 0 };
    const avatar = cloudData?.avatar || '🎮';
    selectedAvatar = avatar;
    const { lv, curXp, totalXp } = calcUserLevel(cloudData);
    const title = getTitleByLevel(lv);
    const badgeLabel = getEquippedBadgeLabel(cloudData);
    const badgeHtml = badgeLabel ? `<span class="badge-pill">${escapeHtml(badgeLabel)}</span>` : '';
    const champHtml = getChampTagHtml(currentUser);

    statusEl.innerHTML = `<span>${escapeHtml(avatar)} <b>${escapeHtml(currentUser)}</b></span><span class="level-pill">Lv.${lv}</span><span class="title-tag">${title}</span>${badgeHtml}${champHtml}`;
    openBtn.style.display = 'none'; logoutBtn.style.display = 'inline-block';
    checkinBtn.style.display = 'inline-block'; profileBtn.style.display = 'inline-block';
    guestThemeBtn.style.display = 'none'; bellBtn.style.display = 'inline-block'; xpWrap.style.display = 'block';

    const checkedToday = cloudData?.checkIn?.lastDate === getTodayStr();
    checkinBtn.textContent = checkedToday ? `✅ 已簽到 (${cloudData?.checkIn?.streak || 1}天)` : '📅 每日簽到';
    checkinBtn.disabled = checkedToday;

    document.getElementById('xpText').textContent = `Lv.${lv} · ${curXp} / 100 XP`;
    document.getElementById('xpTotalText').textContent = `總經驗值：${totalXp} XP`;
    document.getElementById('xpFill').style.width = `${curXp}%`;
    bioBar.style.display = cloudData?.bio ? 'block' : 'none';
    if (cloudData?.bio) bioBar.textContent = `「${cloudData.bio}」`;

    rhythmLink.href = `${GAME_URLS.rhythm}?user=${encodeURIComponent(currentUser)}`;
    driftLink.href = `${GAME_URLS.drift}?user=${encodeURIComponent(currentUser)}`;
    gunLink.href = `${GAME_URLS.gun}?user=${encodeURIComponent(currentUser)}`;
    if (volleyballLink) volleyballLink.href = `${VOLLEYBALL_URL}?user=${encodeURIComponent(currentUser)}`;
    if (minecraftLink) minecraftLink.href = `${MINECRAFT_URL}?user=${encodeURIComponent(currentUser)}`;

    rhythmStats.style.display = 'block';
    rhythmStats.innerHTML = `☁ <b>音遊雲端戰績</b><br>🎵 遊玩場次：${r.plays || 0} ｜ ✨ FC：${r.fcCount || 0}`;
    driftStats.style.display = 'block';
    driftStats.innerHTML = `☁ <b>賽車雲端戰績</b><br>🎖 已解鎖成就：${d.achievements ? Object.keys(d.achievements).length : 0} 個`;
    gunStats.style.display = 'block';
    gunStats.innerHTML = `☁ <b>槍戰雲端戰績</b><br>💀 累計擊殺：${g.kills || 0} ｜ 🏆 勝場：${g.wins || 0}`;
    if (volleyballStats) {
      volleyballStats.style.display = 'block';
      volleyballStats.innerHTML = `☁ <b>排球雲端戰績</b><br>🏆 勝場：${v.wins || 0} ｜ 🎯 總得分：${v.points || 0}`;
    }

    pingOnline(currentUser, 'hub');
    refreshSocial();
  } else {
    statusEl.innerHTML = `<span>👤 尚未登入（使用本機訪客模式）</span>`;
    openBtn.style.display = 'inline-block'; logoutBtn.style.display = 'none';
    checkinBtn.style.display = 'none'; profileBtn.style.display = 'none';
    guestThemeBtn.style.display = 'inline-block'; bellBtn.style.display = 'none';
    xpWrap.style.display = 'none'; bioBar.style.display = 'none';
    rhythmLink.href = GAME_URLS.rhythm; driftLink.href = GAME_URLS.drift; gunLink.href = GAME_URLS.gun;
    if (volleyballLink) volleyballLink.href = VOLLEYBALL_URL;
    if (minecraftLink) minecraftLink.href = MINECRAFT_URL;
    rhythmStats.style.display = 'none'; driftStats.style.display = 'none'; gunStats.style.display = 'none';
    if (volleyballStats) volleyballStats.style.display = 'none';
    document.getElementById('inviteToastBox').innerHTML = '';
  }
}

async function refreshSocial() {
  if (!currentUser) return;
  cachedReqs = await loadFriendRequests(currentUser, (msg, color) => { showFriendMsg(msg, color); refreshSocial(); });
  await loadFriendsList(currentUser, showFriendMsg, openPkModal);
  cachedInvites = await pollInvites(currentUser);
  updateBellBadge();
}

async function loadUserCloud(user) {
  try { updateLinksAndUI(await fbGet(`hub_users/${user}`)); }
  catch { updateLinksAndUI(null); }
}

document.getElementById('checkinBtn').addEventListener('click', async () => {
  if (!currentUser || !lastCloudData) return;
  const today = getTodayStr();
  if (lastCloudData.checkIn?.lastDate === today) return;
  const yesterday = new Date(Date.now() - 86400000);
  const yStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
  const streak = lastCloudData.checkIn?.lastDate === yStr ? (lastCloudData.checkIn.streak || 0) + 1 : 1;
  const bonus = streak >= 7 ? 60 : (streak >= 3 ? 40 : 25);
  const newXp = Number(lastCloudData.xp || 0) + bonus;
  const newCheckIn = { lastDate: today, streak };
  await Promise.all([
    fbPut(`hub_users/${currentUser}/xp`, newXp),
    fbPut(`hub_users/${currentUser}/checkIn`, newCheckIn)
  ]);
  lastCloudData.xp = newXp; lastCloudData.checkIn = newCheckIn;
  await markQuestDone('checkin_done');
  pushActivity(`📅 ${currentUser} 完成每日簽到（連續 ${streak} 天）`);
  if (streak === 7) broadcastAutoAnnouncement(`🔥 恭喜「${currentUser}」達成連續簽到 7 天，解鎖連簽達人徽章！`);
  updateLinksAndUI(lastCloudData);
});

async function loadLeaderboard() {
  const listEl = document.getElementById('rankList');
  listEl.innerHTML = '<div class="empty-msg">載入排行榜中...</div>';
  try {
    const all = await fbGet('hub_users');
    if (!all) { listEl.innerHTML = '<div class="empty-msg">尚無玩家資料</div>'; return; }
    const rows = Object.entries(all).map(([name, d]) => {
      const lvInfo = calcUserLevel(d);
      return {
        name, data: d, totalXp: lvInfo.totalXp, lv: lvInfo.lv,
        rhythm: Number(d?.rhythm?.fcCount || 0),
        drift: d?.drift?.achievements ? Object.keys(d.drift.achievements).length : 0,
        gun: Number(d?.gun?.kills || 0),
        volleyball: Number(d?.volleyball?.wins || 0)
      };
    });
    rows.sort((a, b) => (b[currentRankSort] || 0) - (a[currentRankSort] || 0));
    const unitMap = { totalXp: 'XP', rhythm: 'FC', drift: '成就', gun: '擊殺', volleyball: '勝場' };
    listEl.innerHTML = rows.slice(0, 10).map((r, i) => {
      const bLbl = getEquippedBadgeLabel(r.data);
      const cTag = getChampTagHtml(r.name);
      return `
        <div class="rank-row">
          <div class="rank-left">
            <span class="rank-num">#${i + 1}</span>
            <div>
              <div class="rank-name">${escapeHtml(r.data.avatar || '🎮')} ${escapeHtml(r.name)} <span style="font-size:11px; color:var(--accent);">Lv.${r.lv}</span> ${bLbl ? `<span class="badge-pill">${escapeHtml(bLbl)}</span>` : ''} ${cTag}</div>
              <div class="rank-bio">${escapeHtml(r.data.bio || '這個人很懶，還沒寫簽名')}</div>
            </div>
          </div>
          <div class="rank-score">${r[currentRankSort]} ${unitMap[currentRankSort]}</div>
        </div>
      `;
    }).join('');
  } catch { listEl.innerHTML = '<div class="empty-msg" style="color:#ff5252;">排行榜載入失敗</div>'; }
}

document.querySelectorAll('.rank-filter').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.rank-filter').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentRankSort = btn.dataset.sort;
    loadLeaderboard();
  });
});

const bellModal = document.getElementById('bellModal');
document.getElementById('bellBtn').addEventListener('click', () => {
  const content = document.getElementById('bellContent');
  const items = [];
  cachedReqs.forEach(name => items.push(`<div class="bell-item">👤 <b>${escapeHtml(name)}</b> 傳送了好友申請給你（請至「好友系統」處理）</div>`));
  cachedInvites.forEach(inv => items.push(`<div class="bell-item">🎮 <b>${escapeHtml(inv.from)}</b> 邀請你加入房間 <b>#${escapeHtml(inv.room)}</b></div>`));
  content.innerHTML = items.length ? items.join('') : '<div class="empty-msg">目前沒有新通知</div>';
  bellModal.style.display = 'flex';
});
document.getElementById('closeBellBtn').addEventListener('click', () => { bellModal.style.display = 'none'; });

const profileModal = document.getElementById('profileModal');
function renderPickers() {
  document.getElementById('themePicker').innerHTML = THEMES.map(t =>
    `<button type="button" class="theme-opt ${t.id === currentTheme ? 'selected' : ''}" data-theme="${t.id}" style="color:${t.color};">${t.name}</button>`
  ).join('');
  document.querySelectorAll('.theme-opt').forEach(btn => {
    btn.addEventListener('click', () => { applyTheme(btn.dataset.theme); renderPickers(); });
  });
  document.getElementById('avatarPicker').innerHTML = AVATARS.map(a =>
    `<button type="button" class="avatar-opt ${a === selectedAvatar ? 'selected' : ''}" data-avatar="${a}">${a}</button>`
  ).join('');
  document.querySelectorAll('.avatar-opt').forEach(btn => {
    btn.addEventListener('click', () => { selectedAvatar = btn.dataset.avatar; renderPickers(); });
  });
}
function openProfileModal() {
  document.getElementById('profileAccountSection').style.display = currentUser ? 'block' : 'none';
  if (currentUser) {
    selectedAvatar = lastCloudData?.avatar || '🎮';
    document.getElementById('bioInput').value = lastCloudData?.bio || '';
    document.getElementById('profileMsg').textContent = '';
  }
  renderPickers();
  profileModal.style.display = 'flex';
}
document.getElementById('profileBtn').addEventListener('click', openProfileModal);
document.getElementById('guestThemeBtn').addEventListener('click', openProfileModal);
document.getElementById('closeProfileBtn').addEventListener('click', () => { profileModal.style.display = 'none'; });
document.getElementById('saveProfileBtn').addEventListener('click', async () => {
  if (!currentUser) return;
  const bio = document.getElementById('bioInput').value.trim().slice(0, 36);
  await Promise.all([
    fbPut(`hub_users/${currentUser}/avatar`, selectedAvatar),
    fbPut(`hub_users/${currentUser}/bio`, bio)
  ]);
  lastCloudData.avatar = selectedAvatar; lastCloudData.bio = bio;
  profileModal.style.display = 'none'; updateLinksAndUI(lastCloudData);
});

function copyTextSafe(text, btn, okLabel) {
  const origin = btn.textContent;
  const done = () => { btn.textContent = okLabel; setTimeout(() => { btn.textContent = origin; }, 1800); };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done).catch(() => prompt('請手動複製：', text));
  else prompt('請手動複製：', text);
}
document.getElementById('copyProfileBtn').addEventListener('click', function () {
  const d = lastCloudData?.drift || {}, g = lastCloudData?.gun || {}, r = lastCloudData?.rhythm || {};
  const v = lastCloudData?.volleyball || { wins: 0, points: 0 };
  const ach = d.achievements ? Object.keys(d.achievements).length : 0;
  copyTextSafe(`【Game Hub 玩家名片】\n${lastCloudData?.avatar || '🎮'} ${currentUser}\n${document.getElementById('xpText').textContent}\n🎵 FC：${r.fcCount || 0}｜🏎 成就：${ach}｜🔫 擊殺：${g.kills || 0}｜🏐 排球勝場：${v.wins || 0}`, this, '✅ 已複製名片！');
});
document.querySelectorAll('.btn-copy').forEach(btn => {
  btn.addEventListener('click', () => copyTextSafe(btn.dataset.url, btn, '✅ 已複製網址！'));
});

document.getElementById('addFriendBtn').addEventListener('click', () => {
  const input = document.getElementById('addFriendInput');
  sendFriendRequest(currentUser, input.value, showFriendMsg).then(() => { input.value = ''; });
});
document.getElementById('chatSendBtn').addEventListener('click', async () => {
  const input = document.getElementById('chatInput');
  if (await sendChatMessage(currentUser, lastCloudData?.avatar || '🎮', getEquippedBadgeLabel(lastCloudData), input.value)) {
    input.value = ''; markQuestDone('chat_once');
  }
});
document.getElementById('chatInput').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('chatSendBtn').click();
});
document.querySelectorAll('.quick-btn').forEach(btn => {
  btn.addEventListener('click', async () => {
    if (!currentUser) { document.getElementById('chatMsgTip').textContent = '請先登入帳號才能揪團！'; return; }
    const game = btn.dataset.game;
    const gameLabel = GAME_NAMES[game] || (game === 'volleyball' ? '3D 排球 6v6' : game);
    const room = prompt(`請輸入 ${gameLabel} 的房間代碼：`, '1001');
    if (!room || !room.trim()) return;
    const cleanRoom = room.trim().slice(0, 12);
    await sendChatMessage(currentUser, lastCloudData?.avatar || '🎮', getEquippedBadgeLabel(lastCloudData), `來玩 ${gameLabel} 吧！`, { game, room: cleanRoom });
    pushActivity(`🎮 ${currentUser} 發起了 ${gameLabel} 房間 #${cleanRoom}`);
    markQuestDone('chat_once');
  });
});

const authModal = document.getElementById('authModal');
const authMsg = document.getElementById('authMsg');
document.getElementById('openAuthBtn').addEventListener('click', () => { authMsg.textContent = ''; authModal.style.display = 'flex'; });
document.getElementById('closeAuthBtn').addEventListener('click', () => { authModal.style.display = 'none'; });

document.getElementById('registerSubmitBtn').addEventListener('click', async () => {
  const u = cleanUser(document.getElementById('authUser').value);
  const p = document.getElementById('authPass').value;
  if (u.length < 3) { authMsg.textContent = '帳號需為 3 碼以上英數字'; return; }
  if (p.length < 4) { authMsg.textContent = '密碼需至少 4 碼'; return; }
  authMsg.textContent = '註冊中...';
  try {
    if (await fbGet(`hub_users/${u}`)) { authMsg.textContent = '此帳號已被註冊！'; return; }
    const initData = {
      passHash: await hashPass(p), xp: 0, avatar: '🎮', bio: '', equippedBadge: 'newbie',
      createdAt: Date.now(), lastSeen: Date.now(), currentGame: 'hub',
      checkIn: { lastDate: '', streak: 0 },
      dailyQuests: { date: getTodayStr(), done: {}, claimed: {} },
      rhythm: { plays: 0, fcCount: 0 },
      drift: { achievements: {}, bestTimes: {} },
      gun: { kills: 0, wins: 0, matches: 0 },
      volleyball: { wins: 0, matches: 0, points: 0 },
      friends: {}
    };
    await fbPut(`hub_users/${u}`, initData);
    currentUser = u; safeSetStorage('hub_user', u); authModal.style.display = 'none';
    pushActivity(`🎉 歡迎新玩家「${u}」加入 Game Hub 大廳！`);
    broadcastAutoAnnouncement(`🎉 歡迎新玩家「${u}」加入 Game Hub 大廳！`);
    updateLinksAndUI(initData);
  } catch { authMsg.textContent = '連線失敗，請稍後再試'; }
});

document.getElementById('loginSubmitBtn').addEventListener('click', async () => {
  const u = cleanUser(document.getElementById('authUser').value);
  const p = document.getElementById('authPass').value;
  if (!u || !p) { authMsg.textContent = '請輸入帳號與密碼'; return; }
  authMsg.textContent = '驗證中...';
  try {
    const data = await fbGet(`hub_users/${u}`);
    if (!data) { authMsg.textContent = '找不到此帳號'; return; }
    if (data.passHash !== await hashPass(p)) { authMsg.textContent = '密碼錯誤'; return; }
    currentUser = u; safeSetStorage('hub_user', u); authModal.style.display = 'none'; updateLinksAndUI(data);
  } catch { authMsg.textContent = '連線失敗，請稍後再試'; }
});

document.getElementById('logoutBtn').addEventListener('click', () => {
  currentUser = ''; safeRemoveStorage('hub_user'); updateLinksAndUI(null);
});

(async () => {
  await loadWeeklyChamps();
  loadAnnouncement();
  loadActivityFeed();
  if (currentUser) loadUserCloud(currentUser); else updateLinksAndUI(null);
})();
setInterval(() => {
  if (currentUser) { pingOnline(currentUser, 'hub'); refreshSocial(); }
  if (document.getElementById('hubTab').classList.contains('active')) loadActivityFeed();
  if (document.getElementById('chatTab').classList.contains('active')) loadChatMessages(currentUser);
}, 5000);
