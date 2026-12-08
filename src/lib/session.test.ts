import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cacheMember,
  clearMemberSession,
  getStoredAccessToken,
  getStoredRefreshToken,
  loadCachedMember,
  REFRESH_SESSION_KEY,
  SESSION_KEY,
  SESSION_USER_KEY,
  saveMemberSession,
} from './session';
import type { Member } from '../data';

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
  removeItem(key: string) { this.values.delete(key); }
  clear() { this.values.clear(); }
}

const member: Member = {
  id: 'member-1',
  username: 'Test Member',
  line: 'Blue Line',
  shift: 'B Shift',
  status: 'Verified',
  joined: '—',
  lastActive: 'Now',
};

describe('persistent member session storage', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', new MemoryStorage());
    vi.stubGlobal('sessionStorage', new MemoryStorage());
  });

  afterEach(() => vi.unstubAllGlobals());

  it('saves, reloads and clears the access token, refresh token and cached member', () => {
    saveMemberSession('access-token', 'refresh-token', member);
    expect(getStoredAccessToken()).toBe('access-token');
    expect(getStoredRefreshToken()).toBe('refresh-token');
    expect(loadCachedMember()).toEqual(member);

    clearMemberSession();
    expect(getStoredAccessToken()).toBeNull();
    expect(getStoredRefreshToken()).toBeNull();
    expect(loadCachedMember()).toBeNull();
  });

  it('removes a stale refresh token when a session is saved without one', () => {
    saveMemberSession('old-access', 'old-refresh', member);
    saveMemberSession('new-access', undefined, member);
    expect(getStoredAccessToken()).toBe('new-access');
    expect(localStorage.getItem(REFRESH_SESSION_KEY)).toBeNull();
  });

  it('migrates a legacy tab session once without overwriting newer local values', () => {
    sessionStorage.setItem(SESSION_KEY, 'legacy-access');
    sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify(member));
    expect(getStoredAccessToken()).toBe('legacy-access');
    expect(loadCachedMember()).toEqual(member);

    localStorage.setItem(SESSION_KEY, 'newer-access');
    sessionStorage.setItem(SESSION_KEY, 'stale-tab-access');
    expect(getStoredAccessToken()).toBe('newer-access');
  });

  it('keeps the cached member in sync with profile updates', () => {
    saveMemberSession('access-token', 'refresh-token', member);
    cacheMember({ ...member, username: 'Updated Member' });
    expect(loadCachedMember()?.username).toBe('Updated Member');
    expect(localStorage.getItem(SESSION_USER_KEY)).toContain('Updated Member');
  });
});
