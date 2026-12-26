import { escapeHtml } from './config.js?v=3';
import { fbGet, fbPost } from './api.js?v=3';

let lastSendAt = 0;

function formatTime(ts) {
  const d = new Date(ts || Date.now());
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export async function loadChatMessages(currentUser) {
  const box = document.getElementById('chatMessages');
  try {
    const data = await fbGet('hub_chat');
    if (!data) {
      box.innerHTML = '<div class="empty-msg">目前還沒有訊息，來搶頭香吧！</div>';
      return;
    }
    const items = Object.values(data)
      .filter(m => m && m.text)
      .sort((a, b) => (a.at || 0) - (b.at || 0))
      .slice(-40);
    const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    box.innerHTML = items.map(m => `
      <div class="chat-msg ${m.user === currentUser ? 'mine' : ''}">
        <div class="chat-meta">
          <b>${escapeHtml(m.avatar || '🎮')} ${escapeHtml(m.user || '訪客')}</b>
          <span>${formatTime(m.at)}</span>
        </div>
        <div>${escapeHtml(m.text)}</div>
      </div>
    `).join('');
    if (nearBottom) box.scrollTop = box.scrollHeight;
  } catch {
    box.innerHTML = '<div class="empty-msg" style="color:#ff5252;">聊天室載入失敗。</div>';
  }
}

export async function sendChatMessage(currentUser, avatar, text) {
  const tip = document.getElementById('chatMsgTip');
  if (!currentUser) { tip.textContent = '請先登入帳號才能發言！'; return false; }
  const clean = (text || '').trim().slice(0, 120);
  if (!clean) return false;
  if (Date.now() - lastSendAt < 1500) {
    tip.textContent = '發言太快囉，請稍等一下～';
    return false;
  }
  lastSendAt = Date.now();
  tip.textContent = '';
  try {
    await fbPost('hub_chat', {
      user: currentUser,
      avatar: avatar || '🎮',
      text: clean,
      at: Date.now()
    });
    await loadChatMessages(currentUser);
    return true;
  } catch {
    tip.textContent = '發送失敗，請檢查網路。';
    return false;
  }
}