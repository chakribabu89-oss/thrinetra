import type { Member } from '../data';

export const SESSION_KEY = 'thrinetra:member-session';
export const REFRESH_SESSION_KEY = 'thrinetra:member-refresh';
export const SESSION_USER_KEY = 'thrinetra:member-user';
const LEGACY_SESSION_KEY = SESSION_KEY;
const LEGACY_USER_KEY = SESSION_USER_KEY;

function migrateLegacySession() {
  try {
    if (!localStorage.getItem('thrinetra:legacy-session-migrated')) {
      const legacyToken = sessionStorage.getItem(LEGACY_SESSION_KEY);
      const legacyUser = sessionStorage.getItem(LEGACY_USER_KEY);
      if (!localStorage.getItem(SESSION_KEY) && legacyToken) localStorage.setItem(SESSION_KEY, legacyToken);
      if (!localStorage.getItem(SESSION_USER_KEY) && legacyUser) localStorage.setItem(SESSION_USER_KEY, legacyUser);
      localStorage.setItem('thrinetra:legacy-session-migrated', '1');
    }
  } catch { /* Storage can be unavailable in private browsing. */ }
}

export function getStoredAccessToken(): string | null {
  migrateLegacySession();
  try { return localStorage.getItem(SESSION_KEY); } catch { return null; }
}

export function getStoredRefreshToken(): string | null {
  try { return localStorage.getItem(REFRESH_SESSION_KEY); } catch { return null; }
}

export function loadCachedMember(): Member | null {
  try {
    const raw = localStorage.getItem(SESSION_USER_KEY);
    if (!raw) return null;
    const member = JSON.parse(raw) as Member;
    if (!member.id || !member.username || !['Verified', 'Pending', 'Deactivated'].includes(member.status)) return null;
    return member;
  } catch {
    return null;
  }
}

export function cacheMember(member: Member) {
  try { localStorage.setItem(SESSION_USER_KEY, JSON.stringify(member)); } catch { /* The API session still works. */ }
}

export function saveMemberSession(token: string, refreshToken: string | undefined, member: Member) {
  try {
    localStorage.setItem(SESSION_KEY, token);
    if (refreshToken) localStorage.setItem(REFRESH_SESSION_KEY, refreshToken);
    else localStorage.removeItem(REFRESH_SESSION_KEY);
    localStorage.setItem(SESSION_USER_KEY, JSON.stringify(member));
  } catch { /* The validated API session still works in memory. */ }
}

export function updateStoredAccessToken(token: string) {
  try { localStorage.setItem(SESSION_KEY, token); } catch { /* The API session still works in memory. */ }
}

export function updateStoredRefreshToken(token: string) {
  try { localStorage.setItem(REFRESH_SESSION_KEY, token); } catch { /* The API session still works in memory. */ }
}

export function clearMemberSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(REFRESH_SESSION_KEY);
    localStorage.removeItem(SESSION_USER_KEY);
    localStorage.setItem('thrinetra:legacy-session-migrated', '1');
    sessionStorage.removeItem(LEGACY_SESSION_KEY);
    sessionStorage.removeItem(LEGACY_USER_KEY);
  } catch { /* Storage can be unavailable in private browsing. */ }
}
