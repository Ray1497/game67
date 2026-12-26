export const FIREBASE_URL = 'https://gun-game-ff6a6-default-rtdb.firebaseio.com';

export const GAME_URLS = {
  rhythm: 'https://ray1497.github.io/music_game/',
  drift: 'https://ray1497.github.io/Drift/',
  gun: 'https://ray1497.github.io/gun-game/',
  volleyball: 'https://ray1497.github.io/volleyball-game/',
  minecraft: 'https://ray1497.github.io/minecraft-game/'
};

export const GAME_NAMES = {
  hub: '遊戲總站',
  rhythm: '霓虹節拍 SEKAI',
  drift: '霓虹極速漂移 3D',
  gun: '多人槍戰對決',
  volleyball: '3D 排球 6v6',
  minecraft: '3D 體素方塊世界'
};

export const AVATARS = ['🎮', '🎵', '🏎', '🎯', '🏐', '⛏️', '⚡', '👾', '🔥', '🌟', '🐱', '🦊'];

export const THEMES = [
  { id: 'cyber', name: '賽博青紫', color: '#00ffff' },
  { id: 'sakura', name: '櫻花粉紅', color: '#ff6b9d' },
  { id: 'sunset', name: '落日金橙', color: '#ff9f43' },
  { id: 'emerald', name: '翡翠矩陣', color: '#00e676' }
];

export const BADGES = [
  { id: 'newbie', icon: '🌱', name: '初來乍到', desc: '首次登入總站', check: d => Boolean(d) },
  { id: 'streak7', icon: '🔥', name: '連簽達人', desc: '連續簽到 7 天', check: d => (d?.checkIn?.streak || 0) >= 7 },
  { id: 'social3', icon: '💬', name: '社交達人', desc: '擁有 3 位以上好友', check: d => Object.keys(d?.friends || {}).length >= 3 },
  { id: 'vb_win', icon: '🏐', name: '排球好手', desc: '在 3D 排球贏得 1 場勝利', check: d => (d?.volleyball?.wins || 0) >= 1 },
  { id: 'allrounder', icon: '👑', name: '全能玩家', desc: '四款遊戲皆有紀錄', check: d => (d?.rhythm?.plays || 0) > 0 && (d?.gun?.matches || 0) > 0 && (d?.volleyball?.matches || 0) > 0 && Object.keys(d?.drift?.achievements || {}).length > 0 }
];

export const DAILY_QUESTS = [
  { id: 'visit_rank', title: '拜訪全站排行榜 1 次', xp: 30 },
  { id: 'chat_once', title: '在世界聊天室發言 1 次', xp: 30 },
  { id: 'checkin_done', title: '完成今日簽到', xp: 30 }
];

export function getTitleByLevel(lv) {
  if (lv >= 20) return '傳奇大師';
  if (lv >= 10) return '全能王牌';
  if (lv >= 5) return '霓虹老手';
  return '初出茅廬';
}

export function calcUserLevel(data) {
  const d = data?.drift || {};
  const g = data?.gun || {};
  const r = data?.rhythm || {};
  const v = data?.volleyball || {};
  const totalXp = Number(data?.xp || 0)
    + (d.achievements ? Object.keys(d.achievements).length * 40 : 0)
    + (Number(g.kills || 0) * 5) + (Number(g.wins || 0) * 30)
    + (Number(r.plays || 0) * 10) + (Number(r.fcCount || 0) * 35)
    + (Number(v.matches || 0) * 15) + (Number(v.wins || 0) * 25);
  return { lv: Math.floor(totalXp / 100) + 1, curXp: totalXp % 100, totalXp };
}

export function formatLastSeen(ts) {
  if (!ts) return '尚未上線紀錄';
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 120) return '目前在線';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分鐘前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小時前`;
  return `${Math.floor(diffSec / 86400)} 天前`;
}

export function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}
