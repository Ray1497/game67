export const FIREBASE_URL = 'https://gun-game-ff6a6-default-rtdb.firebaseio.com';

export const GAME_URLS = {
  rhythm: 'https://ray1497.github.io/music_game/',
  drift: 'https://ray1497.github.io/Drift/',
  gun: 'https://ray1497.github.io/gun-game/'
};

export const GAME_NAMES = {
  hub: '遊戲總站',
  rhythm: '霓虹節拍 SEKAI',
  drift: '霓虹極速漂移 3D',
  gun: '多人槍戰對決'
};

export const AVATARS = ['🎮', '🎵', '🏎', '🎯', '⚡', '👾', '🔥', '🌟', '🐱', '🦊'];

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
  const totalXp = Number(data?.xp || 0)
    + (d.achievements ? Object.keys(d.achievements).length * 40 : 0)
    + (Number(g.kills || 0) * 5) + (Number(g.wins || 0) * 30)
    + (Number(r.plays || 0) * 10) + (Number(r.fcCount || 0) * 35);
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