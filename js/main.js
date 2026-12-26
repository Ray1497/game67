import { GAME_URLS, AVATARS, getTitleByLevel, calcUserLevel, escapeHtml } from './config.js?v=3';
import { safeGetStorage, safeSetStorage, safeRemoveStorage, cleanUser, hashPass, fbGet, fbPut, pingOnline } from './api.js?v=3';
import { loadFriendRequests, loadFriendsList, sendFriendRequest, pollInvites } from './friends.js?v=3';
import { loadChatMessages, sendChatMessage } from './chat.js?v=3';

let currentUser = safeGetStorage('hub_user', '');
let lastCloudData = null;
let selectedAvatar = '🎮';
let currentRankSort = 'totalXp';
let cachedReqs = [];
let cachedInvites = [];

// 分頁切換
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-page').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.tab).classList.add('active');
    if (btn.dataset.tab === 'rankTab') loadLeaderboard();
    if (btn.dataset.tab === 'chatTab') loadChatMessages(currentUser);
    if (btn.dataset.tab === 'socialTab') loadFriendsList(currentUser, showFriendMsg);
  });
});

function showFriendMsg(text, color = '#ffeb3b') {
  const el = document.getElementById('friendMsg');
  el.textContent = text;
  el.style.color = color;
}

function updateBellBadge() {
  const total = cachedReqs.length + cachedInvites.length;
  const badge = document.getElementById('bellBadge');
  badge.style.display = total > 0 ? 'inline-block' : 'none';
  badge.textContent = String(total);
}

function getTodayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function updateLinksAndUI(cloudData = null) {
  lastCloudData = cloudData;
  const statusEl = document.getElementById('accountStatus');
  const openBtn = document.getElementById('openAuthBtn');
  const logoutBtn = document.getElementById('logoutBtn');
  const checkinBtn = document.getElementById('checkinBtn');
  const profileBtn = document.getElementById('profileBtn');
  const bellBtn = document.getElementById('bellBtn');
  const xpWrap = document.getElementById('xpWrap');
  const bioBar = document.getElementById('bioBar');

  const rhythmLink = document.getElementById('rhythmLink');
  const driftLink = document.getElementById('driftLink');
  const gunLink = document.getElementById('gunLink');
  const rhythmStats = document.getElementById('rhythmCloudStats');
  const driftStats = document.getElementById('driftCloudStats');
  const gunStats = document.getElementById('gunCloudStats');

  if (currentUser) {
    const d = cloudData?.drift || {};
    const g = cloudData?.gun || {};
    const r = cloudData?.rhythm || {};
    const avatar = cloudData?.avatar || '🎮';
    selectedAvatar = avatar;
    const { lv, curXp, totalXp } = calcUserLevel(cloudData);
    const title = getTitleByLevel(lv);

    statusEl.innerHTML = `<span>${escapeHtml(avatar)} <b>${escapeHtml(currentUser)}</b></span><span class="level-pill">Lv.${lv}</span><span class="title-tag">${title}</span>`;
    openBtn.style.display = 'none';
    logoutBtn.style.display = 'inline-block';
    checkinBtn.style.display = 'inline-block';
    profileBtn.style.display = 'inline-block';
    bellBtn.style.display = 'inline-block';
    xpWrap.style.display = 'block';

    const checkedToday = cloudData?.checkIn?.lastDate === getTodayStr();
    checkinBtn.textContent = checkedToday ? `✅ 已簽到 (${cloudData?.checkIn?.streak || 1}天)` : '📅 每日簽到';
    checkinBtn.disabled = checkedToday;

    document.getElementById('xpText').textContent = `Lv.${lv} · ${curXp} / 100 XP`;
    document.getElementById('xpTotalText').textContent = `總經驗值：${totalXp} XP`;
    document.getElementById('xpFill').style.width = `${curXp}%`;

    if (cloudData?.bio) {
      bioBar.style.display = 'block';
      bioBar.textContent = `「${cloudData.bio}」`;
    } else {
      bioBar.style.display = 'none';
    }

    rhythmLink.href = `${GAME_URLS.rhythm}?user=${encodeURIComponent(currentUser)}`;
    driftLink.href = `${GAME_URLS.drift}?user=${encodeURIComponent(currentUser)}`;
    gunLink.href = `${GAME_URLS.gun}?user=${encodeURIComponent(currentUser)}`;

    rhythmStats.style.display = 'block';
    rhythmStats.innerHTML = `☁ <b>音遊雲端戰績</b><br>🎵 遊玩場次：${r.plays || 0} ｜ ✨ FC：${r.fcCount || 0}`;
    const achCount = d.achievements ? Object.keys(d.achievements).length : 0;
    driftStats.style.display = 'block';
    driftStats.innerHTML = `☁ <b>賽車雲端戰績</b><br>🎖 已解鎖成就：${achCount} 個`;
    gunStats.style.display = 'block';
    gunStats.innerHTML = `☁ <b>槍戰雲端戰績</b><br>💀 累計擊殺：${g.kills || 0} ｜ 🏆 勝場：${g.wins || 0}`;

    pingOnline(currentUser, 'hub');
    refreshSocial();
  } else {
    statusEl.innerHTML = `<span>👤 尚未登入（使用本機訪客模式）</span>`;
    openBtn.style.display = 'inline-block';
    logoutBtn.style.display = 'none';
    checkinBtn.style.display = 'none';
    profileBtn.style.display = 'none';
    bellBtn.style.display = 'none';
    xpWrap.style.display = 'none';
    bioBar.style.display = 'none';

    rhythmLink.href = GAME_URLS.rhythm;
    driftLink.href = GAME_URLS.drift;
    gunLink.href = GAME_URLS.gun;

    rhythmStats.style.display = 'none';
    driftStats.style.display = 'none';
    gunStats.style.display = 'none';
    document.getElementById('inviteToastBox').innerHTML = '';
    document.getElementById('friendList').innerHTML = '<div class="empty-msg">請先登入總站帳號以查看好友列表。</div>';
  }
}

async function refreshSocial() {
  if (!currentUser) return;
  cachedReqs = await loadFriendRequests(currentUser, (msg, color) => {
    showFriendMsg(msg, color);
    refreshSocial();
  });
  await loadFriendsList(currentUser, showFriendMsg);
  cachedInvites = await pollInvites(currentUser);
  updateBellBadge();
}

async function loadUserCloud(user) {
  try { updateLinksAndUI(await fbGet(`hub_users/${user}`)); }
  catch { updateLinksAndUI(null); }
}

// 每日簽到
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
  lastCloudData.xp = newXp;
  lastCloudData.checkIn = newCheckIn;
  updateLinksAndUI(lastCloudData);
});

// 排行榜
async function loadLeaderboard() {
  const listEl = document.getElementById('rankList');
  listEl.innerHTML = '<div class="empty-msg">載入排行榜中...</div>';
  try {
    const all = await fbGet('hub_users');
    if (!all) { listEl.innerHTML = '<div class="empty-msg">尚無玩家資料</div>'; return; }
    const rows = Object.entries(all).map(([name, d]) => {
      const lvInfo = calcUserLevel(d);
      const rFc = Number(d?.rhythm?.fcCount || 0);
      const dAch = d?.drift?.achievements ? Object.keys(d.drift.achievements).length : 0;
      const gKills = Number(d?.gun?.kills || 0);
      return { name, data: d, totalXp: lvInfo.totalXp, lv: lvInfo.lv, rhythm: rFc, drift: dAch, gun: gKills };
    });
    rows.sort((a, b) => (b[currentRankSort] || 0) - (a[currentRankSort] || 0));
    const unitMap = { totalXp: 'XP', rhythm: 'FC', drift: '成就', gun: '擊殺' };
    listEl.innerHTML = rows.slice(0, 10).map((r, i) => `
      <div class="rank-row">
        <div class="rank-left">
          <span class="rank-num">#${i + 1}</span>
          <div>
            <div class="rank-name">${escapeHtml(r.data.avatar || '🎮')} ${escapeHtml(r.name)} <span style="font-size:11px; color:#00d2ff;">Lv.${r.lv}</span></div>
            <div class="rank-bio">${escapeHtml(r.data.bio || '這個人很懶，還沒寫簽名')}</div>
          </div>
        </div>
        <div class="rank-score">${r[currentRankSort]} ${unitMap[currentRankSort]}</div>
      </div>
    `).join('');
  } catch {
    listEl.innerHTML = '<div class="empty-msg" style="color:#ff5252;">排行榜載入失敗</div>';
  }
}

document.querySelectorAll('.rank-filter').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.rank-filter').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentRankSort = btn.dataset.sort;
    loadLeaderboard();
  });
});

// 通知中心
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

// 個人名片設定
const profileModal = document.getElementById('profileModal');
const avatarPicker = document.getElementById('avatarPicker');
function renderAvatarPicker() {
  avatarPicker.innerHTML = AVATARS.map(a =>
    `<button type="button" class="avatar-opt ${a === selectedAvatar ? 'selected' : ''}" data-avatar="${a}">${a}</button>`
  ).join('');
  avatarPicker.querySelectorAll('.avatar-opt').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedAvatar = btn.dataset.avatar;
      renderAvatarPicker();
    });
  });
}
document.getElementById('profileBtn').addEventListener('click', () => {
  selectedAvatar = lastCloudData?.avatar || '🎮';
  document.getElementById('bioInput').value = lastCloudData?.bio || '';
  document.getElementById('profileMsg').textContent = '';
  renderAvatarPicker();
  profileModal.style.display = 'flex';
});
document.getElementById('closeProfileBtn').addEventListener('click', () => { profileModal.style.display = 'none'; });
document.getElementById('saveProfileBtn').addEventListener('click', async () => {
  if (!currentUser) return;
  const bio = document.getElementById('bioInput').value.trim().slice(0, 36);
  await Promise.all([
    fbPut(`hub_users/${currentUser}/avatar`, selectedAvatar),
    fbPut(`hub_users/${currentUser}/bio`, bio)
  ]);
  lastCloudData.avatar = selectedAvatar;
  lastCloudData.bio = bio;
  profileModal.style.display = 'none';
  updateLinksAndUI(lastCloudData);
});

// 複製文字
function copyTextSafe(text, btn, okLabel) {
  const origin = btn.textContent;
  const done = () => { btn.textContent = okLabel; setTimeout(() => { btn.textContent = origin; }, 1800); };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done).catch(() => prompt('請手動複製：', text));
  else prompt('請手動複製：', text);
}
document.getElementById('copyProfileBtn').addEventListener('click', function () {
  const d = lastCloudData?.drift || {}, g = lastCloudData?.gun || {}, r = lastCloudData?.rhythm || {};
  const ach = d.achievements ? Object.keys(d.achievements).length : 0;
  const text = `【Game Hub 玩家名片】\n${lastCloudData?.avatar || '🎮'} 帳號：${currentUser}\n${document.getElementById('xpText').textContent}\n🎵 音遊 FC：${r.fcCount || 0}｜🏎 賽車成就：${ach}｜🔫 槍戰擊殺：${g.kills || 0}`;
  copyTextSafe(text, this, '✅ 已複製名片！');
});
document.querySelectorAll('.btn-copy').forEach(btn => {
  btn.addEventListener('click', () => copyTextSafe(btn.dataset.url, btn, '✅ 已複製網址！'));
});

// 好友與聊天室事件
document.getElementById('addFriendBtn').addEventListener('click', () => {
  const input = document.getElementById('addFriendInput');
  sendFriendRequest(currentUser, input.value, showFriendMsg).then(() => { input.value = ''; });
});
document.getElementById('chatSendBtn').addEventListener('click', async () => {
  const input = document.getElementById('chatInput');
  if (await sendChatMessage(currentUser, lastCloudData?.avatar || '🎮', input.value)) input.value = '';
});
document.getElementById('chatInput').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('chatSendBtn').click();
});

// 登入 / 註冊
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
      passHash: await hashPass(p), xp: 0, avatar: '🎮', bio: '',
      createdAt: Date.now(), lastSeen: Date.now(), currentGame: 'hub',
      checkIn: { lastDate: '', streak: 0 },
      rhythm: { plays: 0, fcCount: 0 },
      drift: { achievements: {}, bestTimes: {} },
      gun: { kills: 0, wins: 0, matches: 0 }, friends: {}
    };
    await fbPut(`hub_users/${u}`, initData);
    currentUser = u; safeSetStorage('hub_user', u); authModal.style.display = 'none'; updateLinksAndUI(initData);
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

// 啟動與定時同步
if (currentUser) loadUserCloud(currentUser); else updateLinksAndUI(null);
setInterval(() => {
  if (currentUser) { pingOnline(currentUser, 'hub'); refreshSocial(); }
  if (document.getElementById('chatTab').classList.contains('active')) loadChatMessages(currentUser);
}, 5000);