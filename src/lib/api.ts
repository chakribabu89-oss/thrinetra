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

export async function apiRequest<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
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
  login: (username: string, password: string) => apiRequest<{ token: string; user: ApiUser }>('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  adminLogin: (username: string, password: string) => apiRequest<{ token: string; user: ApiUser }>('/auth/admin/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  register: (input: { username: string; password: string; metroLine: string; activationKey: string }) => apiRequest<{ token: string; user: ApiUser }>('/auth/register', { method: 'POST', body: JSON.stringify(input) }),
  me: (token: string) => apiRequest<{ user: ApiUser }>('/auth/me', {}, token),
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
  sos: (token: string, location: { eventId?: string; latitude?: number; longitude?: number; accuracy?: number; station?: string; triggerSource?: 'manual' | 'voice' | 'widget' }) => apiRequest<{ event: ApiSosEvent; delivery: { serverReceived: boolean; contactsAttempted: number; contactsConfirmed: number; smsHandedToCarrier: boolean; note: string } }>('/sos', { method: 'POST', body: JSON.stringify(location) }, token),
  activationKey: (token: string) => apiRequest<{ key: string; expiresAt: string }>('/auth/activation-keys', { method: 'POST' }, token),
  adminMembers: (token: string, query = '') => apiRequest<{ members: ApiAdminMember[] }>(`/admin/members${query ? `?query=${encodeURIComponent(query)}` : ''}`, {}, token),
  updateMemberStatus: (token: string, id: string, status: ApiAdminMember['status']) => apiRequest<{ member: Pick<ApiAdminMember, 'id' | 'username' | 'status'> }>(`/admin/members/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }, token),
  adminReports: (token: string) => apiRequest<{ reports: ApiAdminReport[] }>('/admin/reports', {}, token),
  adminKeys: (token: string) => apiRequest<{ keys: ApiActivationKey[] }>('/admin/activation-keys', {}, token),
  adminOfficers: (token: string) => apiRequest<{ officers: ApiOfficer[] }>('/admin/officers', {}, token),
  createOfficer: (token: string, input: OfficerInput) => apiRequest<{ officer: ApiOfficer }>('/admin/officers', { method: 'POST', body: JSON.stringify(input) }, token),
  updateOfficer: (token: string, id: string, input: OfficerInput) => apiRequest<{ officer: ApiOfficer }>(`/admin/officers/${id}`, { method: 'PATCH', body: JSON.stringify(input) }, token),
  deactivateOfficer: (token: string, id: string) => apiRequest<{ officer: ApiOfficer }>(`/admin/officers/${id}`, { method: 'DELETE' }, token),
  adminSosEvents: (token: string) => apiRequest<{ events: ApiSosEvent[] }>('/admin/sos-events', {}, token),
  adminAuditLogs: (token: string) => apiRequest<{ logs: ApiAuditLog[] }>('/admin/audit-logs', {}, token),
};
