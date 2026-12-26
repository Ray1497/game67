import { GAME_URLS, GAME_NAMES, calcUserLevel, formatLastSeen, escapeHtml } from './config.js?v=6';
import { fbGet, fbPut, fbDelete, cleanUser } from './api.js?v=6';

export async function loadFriendRequests(currentUser, onUpdate) {
  const reqBox = document.getElementById('reqBox');
  const reqList = document.getElementById('reqList');
  if (!currentUser) { reqBox.style.display = 'none'; return []; }
  try {
    const reqs = await fbGet(`hub_users/${currentUser}/friendRequests`);
    const names = reqs ? Object.keys(reqs) : [];
    if (names.length === 0) { reqBox.style.display = 'none'; return []; }
    reqBox.style.display = 'block';
    reqList.innerHTML = names.map(name => `
      <div class="req-item">
        <span>👤 <b>${escapeHtml(name)}</b> 想要加你為好友</span>
        <div class="req-btns">
          <button class="btn-accept" data-accept="${escapeHtml(name)}">接受</button>
          <button class="btn-reject" data-reject="${escapeHtml(name)}">拒絕</button>
        </div>
      </div>
    `).join('');
    reqList.querySelectorAll('[data-accept]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const from = btn.dataset.accept;
        await Promise.all([
          fbPut(`hub_users/${currentUser}/friends/${from}`, true),
          fbPut(`hub_users/${from}/friends/${currentUser}`, true),
          fbDelete(`hub_users/${currentUser}/friendRequests/${from}`)
        ]);
        onUpdate?.(`已和「${from}」成為好友！`, '#00e676');
      });
    });
    reqList.querySelectorAll('[data-reject]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const from = btn.dataset.reject;
        await fbDelete(`hub_users/${currentUser}/friendRequests/${from}`);
        onUpdate?.(`已拒絕「${from}」的申請`, '#94a3b8');
      });
    });
    return names;
  } catch { return []; }
}

export async function loadFriendsList(currentUser, showMsg, onSelectFriend = null) {
  const listEl = document.getElementById('friendList');
  if (!currentUser) {
    listEl.innerHTML = '<div class="empty-msg">請先登入總站帳號以查看好友列表。</div>';
    return;
  }
  try {
    const friendsObj = await fbGet(`hub_users/${currentUser}/friends`);
    const friendNames = friendsObj ? Object.keys(friendsObj) : [];
    if (friendNames.length === 0) {
      listEl.innerHTML = '<div class="empty-msg">目前還沒有好友，在上方輸入帳號發送申請吧！</div>';
      return;
    }
    const profiles = await Promise.all(friendNames.map(async name => {
      try { return { name, data: (await fbGet(`hub_users/${name}`)) || {} }; }
      catch { return { name, data: {} }; }
    }));
    profiles.sort((a, b) => {
      const aOn = a.data.lastSeen && (Date.now() - a.data.lastSeen < 120000) ? 1 : 0;
      const bOn = b.data.lastSeen && (Date.now() - b.data.lastSeen < 120000) ? 1 : 0;
      return (bOn - aOn) || (calcUserLevel(b.data).lv - calcUserLevel(a.data).lv);
    });
    listEl.innerHTML = profiles.map(({ name, data }) => {
      const { lv } = calcUserLevel(data);
      const g = data.gun || { kills: 0, wins: 0 };
      const r = data.rhythm || { fcCount: 0 };
      const isOnline = data.lastSeen && (Date.now() - data.lastSeen < 120000);
      const gName = GAME_NAMES[data.currentGame] || '遊戲總站';
      return `
        <div class="friend-card" data-friend="${escapeHtml(name)}" title="點擊查看 PK 戰績對比">
          <div>
            <div class="friend-name">
              <span class="status-dot ${isOnline ? 'online' : 'offline'}"></span>
              ${escapeHtml(data.avatar || '🎮')} ${escapeHtml(name)}
              <span style="font-size:11px; color:#00e676;">Lv.${lv}</span>
            </div>
            <div class="friend-meta">
              ${isOnline ? `<span style="color:#00e676;">● 正在：${escapeHtml(gName)}</span>` : formatLastSeen(data.lastSeen)}<br>
              🎵 FC ${r.fcCount || 0} ｜ 💀 擊殺 ${g.kills || 0}
            </div>
          </div>
          <button class="friend-remove-btn" title="移除好友" data-remove="${escapeHtml(name)}">✕</button>
        </div>
      `;
    }).join('');

    // 點擊卡片開啟 PK 戰績對比
    listEl.querySelectorAll('.friend-card').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.friend-remove-btn')) return;
        const targetName = card.dataset.friend;
        const found = profiles.find(p => p.name === targetName);
        if (found && onSelectFriend) onSelectFriend(found.name, found.data);
      });
    });

    listEl.querySelectorAll('[data-remove]').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const target = btn.dataset.remove;
        await Promise.all([
          fbDelete(`hub_users/${currentUser}/friends/${target}`),
          fbDelete(`hub_users/${target}/friends/${currentUser}`)
        ]);
        showMsg(`已移除好友「${target}」`, '#94a3b8');
        loadFriendsList(currentUser, showMsg, onSelectFriend);
      });
    });
  } catch {
    listEl.innerHTML = '<div class="empty-msg" style="color:#ff5252;">讀取好友列表失敗。</div>';
  }
}

export async function sendFriendRequest(currentUser, rawTarget, showMsg) {
  if (!currentUser) { showMsg('請先登入總站帳號！', '#ff5252'); return; }
  const target = cleanUser(rawTarget);
  if (!target) { showMsg('請輸入有效的帳號', '#ff5252'); return; }
  if (target === currentUser) { showMsg('不能加自己為好友啦 😄', '#ffeb3b'); return; }
  showMsg('搜尋帳號中...', '#00d2ff');
  try {
    const targetData = await fbGet(`hub_users/${target}`);
    if (!targetData) { showMsg(`找不到帳號「${target}」`, '#ff5252'); return; }
    if (targetData.friends && targetData.friends[currentUser]) {
      showMsg(`你和「${target}」已經是好友了！`, '#00e676'); return;
    }
    await fbPut(`hub_users/${target}/friendRequests/${currentUser}`, { at: Date.now() });
    showMsg(`已向「${target}」發送好友申請！`, '#00e676');
  } catch { showMsg('發送失敗，請檢查網路。', '#ff5252'); }
}

export async function pollInvites(currentUser) {
  const box = document.getElementById('inviteToastBox');
  if (!currentUser) { box.innerHTML = ''; return []; }
  try {
    const invites = await fbGet(`hub_users/${currentUser}/invites`);
    if (!invites) { box.innerHTML = ''; return []; }
    const now = Date.now();
    const valid = Object.entries(invites).filter(([, inv]) => inv && (now - (inv.at || 0) < 120000));
    box.innerHTML = valid.map(([id, inv]) => {
      const base = GAME_URLS[inv.game] || GAME_URLS.rhythm;
      const gName = GAME_NAMES[inv.game] || '霓虹節拍 SEKAI';
      const url = `${base}?user=${encodeURIComponent(currentUser)}&room=${encodeURIComponent(inv.room)}`;
      return `
        <div class="inv-card">
          <div>🎮 好友 <b>${escapeHtml(inv.from)}</b> 邀請你加入<br><b>${escapeHtml(gName)}</b> 房間 <b>#${escapeHtml(inv.room)}</b></div>
          <div class="inv-actions">
            <a class="inv-join" href="${url}" data-dismiss="${escapeHtml(id)}">接受並加入</a>
            <button class="inv-dismiss" data-dismiss="${escapeHtml(id)}">忽略</button>
          </div>
        </div>
      `;
    }).join('');
    box.querySelectorAll('[data-dismiss]').forEach(el => {
      el.addEventListener('click', async () => {
        await fbDelete(`hub_users/${currentUser}/invites/${el.dataset.dismiss}`);
        pollInvites(currentUser);
      });
    });
    return valid.map(([, inv]) => inv);
  } catch { return []; }
}