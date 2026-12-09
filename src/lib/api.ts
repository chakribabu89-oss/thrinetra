import { clearMemberSession, getStoredRefreshToken, updateStoredAccessToken, updateStoredRefreshToken } from './session';

const API_URL = import.meta.env.VITE_API_URL ?? '/api';

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public endpoint = '',
    public details?: unknown,
    public requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    const refreshToken = getStoredRefreshToken();
    if (!refreshToken) return null;
    let response: Response;
    try {
      response = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
    } catch (cause) {
      throw new ApiError(`Network request failed: ${cause instanceof Error ? cause.message : 'Unknown network error'}`, 0, 'POST /auth/refresh');
    }
    if (response.status === 401 || response.status === 403) {
      clearMemberSession();
      window.dispatchEvent(new CustomEvent('thrinetra:session-expired'));
      return null;
    }
    const data = await response.json().catch(() => ({})) as { token?: string; refreshToken?: string; error?: string };
    if (!response.ok || !data.token) {
      throw new ApiError(data.error ?? 'Could not refresh your session.', response.status, 'POST /auth/refresh');
    }
    updateStoredAccessToken(data.token);
    if (data.refreshToken) updateStoredRefreshToken(data.refreshToken);
    window.dispatchEvent(new CustomEvent('thrinetra:session-refreshed', { detail: { token: data.token } }));
    return data.token;
  })().finally(() => { refreshPromise = null; });
  return refreshPromise;
}

export async function apiRequest<T>(path: string, options: RequestInit = {}, token?: string, allowRefresh = true): Promise<T> {
  const method = options.method ?? 'GET';
  const endpoint = `${method.toUpperCase()} ${path}`;
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'Unknown network error';
    throw new ApiError(`Network request failed: ${message}`, 0, endpoint);
  }

  const noRefreshPaths = ['/auth/login', '/auth/register', '/auth/admin/login', '/auth/refresh', '/auth/logout'];
  const adminPath = path === '/auth/admin/me' || path.startsWith('/admin/');
  if (response.status === 401 && token && allowRefresh && !adminPath && !noRefreshPaths.includes(path)) {
    const refreshedToken = await refreshAccessToken();
    if (refreshedToken) return apiRequest<T>(path, options, refreshedToken, false);
  }

  const raw = await response.text().catch(() => '');
  let data: Record<string, unknown> = {};
  if (raw) {
    try { data = JSON.parse(raw) as Record<string, unknown>; }
    catch { data = { error: raw.slice(0, 300) || response.statusText || 'Invalid server response.' }; }
  }
  if (!response.ok) {
    const fallback = response.status === 429
      ? 'Too many requests. Please wait before trying again.'
      : response.statusText || 'Request failed.';
    throw new ApiError(
      String(data.error ?? fallback),
      response.status,
      endpoint,
      data.details,
      response.headers.get('x-request-id') ?? undefined,
    );
  }
  return data as T;
}

export interface ApiUser {
  id: string;
  username: string;
  role: 'MEMBER' | 'ADMIN';
  status: 'PENDING' | 'VERIFIED' | 'DEACTIVATED';
  metroLine: string;
  shift: 'A_SHIFT' | 'B_SHIFT' | 'C_SHIFT';
  nearbyVisibility: boolean;
  createdAt: string;
}

export interface ApiSession {
  token: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
  user: ApiUser;
}

export interface ApiStationMatch {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  distanceM: number;
}

export interface ApiNavigationTarget {
  latitude: number;
  longitude: number;
  approximate: boolean;
  label: string;
}

export interface ApiNearbyMember {
  id: string;
  username: string;
  metroLine: string;
  shift: string;
  distanceM: number;
  distanceKm: number;
  bearingDegrees: number;
  stationName: string | null;
  station: ApiStationMatch | null;
  navigationTarget: ApiNavigationTarget;
  locationUpdatedAt: string;
}

export interface ApiNearbyResponse {
  radiusKm: number;
  shift: 'A_SHIFT' | 'B_SHIFT' | 'C_SHIFT';
  station: ApiStationMatch | null;
  locationUpdatedAt: string;
  nearby: ApiNearbyMember[];
}

export interface ApiContact {
  id: string;
  name: string;
  phone: string;
  relationship: string | null;
  verified: boolean;
}

export interface ApiReportComment {
  id: string;
  text: string;
  author: string;
  createdAt: string;
}

export interface ApiReport {
  id: string;
  person: string;
  role: string | null;
  metroLine: string;
  reason: string;
  votes: number;
  voted: boolean;
  escalated: boolean;
  flagged: boolean;
  createdAt: string;
  comments: ApiReportComment[];
}

export interface ApiAdminMember {
  id: string;
  username: string;
  metroLine: string;
  shift: 'A_SHIFT' | 'B_SHIFT' | 'C_SHIFT';
  status: 'PENDING' | 'VERIFIED' | 'DEACTIVATED';
  role: 'MEMBER' | 'ADMIN';
  createdAt: string;
  invitedBy: { username: string } | null;
}

export interface ApiActivationKey {
  id: string;
  key: string;
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
  createdBy: { username: string };
  usedBy: { username: string } | null;
}

export interface ApiPushStatus {
  activeDevices: number;
  pushConfigured: boolean;
  devices?: Array<{
    id: string;
    platform: 'ANDROID' | 'WEB';
    createdAt: string;
    lastSeenAt: string | null;
    user: { id: string; username: string; status: string };
  }>;
}

export interface ApiBroadcastResult {
  configured: boolean;
  total: number;
  sent: number;
  failed: number;
}

export interface ApiAdminReport extends Omit<ApiReport, 'voted' | 'votes' | 'comments'> {
  author: { username: string } | null;
  votes: { userId: string }[];
  comments: (ApiReportComment & { authorId?: string })[];
}

export interface ApiOfficer {
  id: string;
  name: string;
  rank: string;
  unit: string;
  designation: string;
  category: 'EMERGENCY' | 'WORKPLACE' | 'SEXUAL_HARASSMENT' | 'MISCONDUCT';
  phone: string;
  email: string;
  active: boolean;
  verifiedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface ApiSosEvent {
  id: string;
  userId: string;
  status: string;
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  station: string | null;
  contacted: number;
  confirmed: number;
  smsHandedToCarrier: boolean;
  createdAt: string;
  user: { username: string; metroLine: string };
}

export interface ApiCallHistory {
  id: string;
  callId: string;
  direction: 'incoming' | 'outgoing';
  peerName: string;
  status: 'MISSED' | 'DECLINED' | 'CANCELLED' | 'FAILED' | 'ANSWERED' | 'ENDED';
  startedAt: string;
  answeredAt: string | null;
  endedAt: string | null;
  durationSeconds: number;
}

export interface ApiAuditLog {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  metadata: unknown;
  createdAt: string;
  actor: { username: string } | null;
}

export interface OfficerInput {
  name: string;
  rank: string;
  unit: string;
  designation: string;
  category: ApiOfficer['category'];
  phone: string;
  email: string;
  active: boolean;
}

export const socketUrl = import.meta.env.VITE_SOCKET_URL || (API_URL.startsWith('http') ? new URL(API_URL).origin : undefined);

export const api = {
  baseUrl: API_URL,
  login: (username: string, password: string) => apiRequest<ApiSession>('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  adminLogin: (username: string, password: string) => apiRequest<ApiSession>('/auth/admin/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  register: (input: { username: string; password: string; metroLine: string; activationKey: string }) => apiRequest<ApiSession>('/auth/register', { method: 'POST', body: JSON.stringify(input) }),
  refresh: (refreshToken: string) => apiRequest<{ token: string; refreshToken: string; refreshTokenExpiresAt: string }>('/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken }) }),
  logout: (refreshToken: string) => apiRequest<void>('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken }) }),
  me: (token: string) => apiRequest<{ user: ApiUser }>('/auth/me', {}, token),
  updateShift: (token: string, shift: 'A_SHIFT' | 'B_SHIFT' | 'C_SHIFT') => apiRequest<{ user: ApiUser }>('/auth/me', { method: 'PATCH', body: JSON.stringify({ shift }) }, token),
  adminMe: (token: string) => apiRequest<{ user: ApiUser }>('/auth/admin/me', {}, token),
  contacts: (token: string) => apiRequest<{ contacts: ApiContact[] }>('/contacts', {}, token),
  addContact: (token: string, input: { name: string; phone: string; relationship?: string }) => apiRequest<{ contact: ApiContact }>('/contacts', { method: 'POST', body: JSON.stringify(input) }, token),
  deleteContact: (token: string, id: string) => apiRequest<void>(`/contacts/${id}`, { method: 'DELETE' }, token),
  reports: (token: string) => apiRequest<{ reports: ApiReport[] }>('/reports', {}, token),
  addReport: (token: string, input: { person: string; role?: string; metroLine: string; reason: string }) => apiRequest<{ report: ApiReport }>('/reports', { method: 'POST', body: JSON.stringify(input) }, token),
  voteReport: (token: string, id: string) => apiRequest<{ report: ApiReport }>(`/reports/${id}/vote`, { method: 'POST' }, token),
  addComment: (token: string, id: string, text: string) => apiRequest<{ comment: ApiReportComment }>(`/reports/${id}/comments`, { method: 'POST', body: JSON.stringify({ text }) }, token),
  flagReport: (token: string, id: string) => apiRequest<{ flagged: boolean }>(`/reports/${id}/flag`, { method: 'POST' }, token),
  officers: (token: string) => apiRequest<{ officers: ApiOfficer[] }>('/officers', {}, token),
  updateNearbyLocation: (token: string, input: { latitude: number; longitude: number; accuracy?: number; nearbyVisibility: boolean }) => apiRequest<{ location: { latitude: number | null; longitude: number | null; locationAccuracy: number | null; locationSharedAt: string | null; nearbyVisibility: boolean }; station: ApiStationMatch | null }>('/nearby/location', { method: 'PUT', body: JSON.stringify(input) }, token),
  clearNearbyLocation: (token: string) => apiRequest<void>('/nearby/location', { method: 'DELETE' }, token),
  nearby: (token: string, radiusKm: number) => apiRequest<ApiNearbyResponse>(`/nearby?radiusKm=${encodeURIComponent(radiusKm)}`, {}, token),
  callHistory: (token: string) => apiRequest<{ calls: ApiCallHistory[] }>('/calls/history', {}, token),
  incomingCall: (token: string, callId: string) => apiRequest<{
    callId: string;
    caller: { id: string; username: string };
    offer: RTCSessionDescriptionInit;
    expiresAt: string;
  }>(`/calls/${encodeURIComponent(callId)}/incoming`, {}, token),
  sos: (token: string, location: { eventId?: string; latitude?: number; longitude?: number; accuracy?: number; station?: string; triggerSource?: 'manual' | 'voice' | 'widget' }) => apiRequest<{ event: ApiSosEvent; delivery: { serverReceived: boolean; contactsAttempted: number; contactsConfirmed: number; smsHandedToCarrier: boolean; note: string } }>('/sos', { method: 'POST', body: JSON.stringify(location) }, token),
  activationKey: (token: string) => apiRequest<{ key: string; expiresAt: string }>('/auth/activation-keys', { method: 'POST' }, token),
  adminMembers: (token: string, query = '') => apiRequest<{ members: ApiAdminMember[] }>(`/admin/members${query ? `?query=${encodeURIComponent(query)}` : ''}`, {}, token),
  updateMemberStatus: (token: string, id: string, status: ApiAdminMember['status']) => apiRequest<{ member: Pick<ApiAdminMember, 'id' | 'username' | 'status'> }>(`/admin/members/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }, token),
  adminReports: (token: string) => apiRequest<{ reports: ApiAdminReport[] }>('/admin/reports', {}, token),
  adminKeys: (token: string) => apiRequest<{ keys: ApiActivationKey[] }>('/admin/activation-keys', {}, token),
  adminCreateActivationKey: (token: string, expiresInHours: number) => apiRequest<{ key: string; expiresAt: string }>('/admin/activation-keys', { method: 'POST', body: JSON.stringify({ expiresInHours }) }, token),
  adminPushStatus: (token: string) => apiRequest<ApiPushStatus>('/admin/push-status', {}, token),
  adminBroadcast: (token: string, input: { title: string; body: string }) => apiRequest<ApiBroadcastResult & { ok: boolean }>('/admin/broadcast', { method: 'POST', body: JSON.stringify(input) }, token),
  adminOfficers: (token: string) => apiRequest<{ officers: ApiOfficer[] }>('/admin/officers', {}, token),
  createOfficer: (token: string, input: OfficerInput) => apiRequest<{ officer: ApiOfficer }>('/admin/officers', { method: 'POST', body: JSON.stringify(input) }, token),
  updateOfficer: (token: string, id: string, input: OfficerInput) => apiRequest<{ officer: ApiOfficer }>(`/admin/officers/${id}`, { method: 'PATCH', body: JSON.stringify(input) }, token),
  deactivateOfficer: (token: string, id: string) => apiRequest<{ officer: ApiOfficer }>(`/admin/officers/${id}`, { method: 'DELETE' }, token),
  adminSosEvents: (token: string) => apiRequest<{ events: ApiSosEvent[] }>('/admin/sos-events', {}, token),
  adminAuditLogs: (token: string) => apiRequest<{ logs: ApiAuditLog[] }>('/admin/audit-logs', {}, token),
};
