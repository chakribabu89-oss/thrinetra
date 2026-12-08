import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  defaultSettings,
  demoMember,
  initialAlerts,
  initialContacts,
  initialReports,
  officers as demoOfficers,
  type AppAlert,
  type Contact,
  type Member,
  type MetroLine,
  type Officer,
  type SafetyReport,
  type SafetySettings,
  type Shift,
} from '../data';
import { api, socketUrl, ApiError, type ApiContact, type ApiOfficer, type ApiReport, type ApiUser } from '../lib/api';
import { cacheMember, clearMemberSession, getStoredAccessToken, getStoredRefreshToken, loadCachedMember, saveMemberSession } from '../lib/session';
import { getNativeBridge } from '../native';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface EmergencyState {
  active: boolean;
  stage: 'locating' | 'sending' | 'delivered' | 'cancelled';
  startedAt: number;
}

export type ConnectionState = 'demo' | 'connecting' | 'live' | 'offline';

interface AppContextValue {
  user: Member;
  contacts: Contact[];
  reports: SafetyReport[];
  officers: Officer[];
  alerts: AppAlert[];
  settings: SafetySettings;
  activationKey: string | null;
  emergency: EmergencyState;
  toast: string | null;
  installPrompt: BeforeInstallPromptEvent | null;
  unreadAlerts: number;
  liveMode: boolean;
  connection: ConnectionState;
  socket: Socket | null;
  showToast: (message: string) => void;
  refreshReports: () => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string, line: MetroLine, activationKey: string) => Promise<void>;
  logout: () => void;
  updateUser: (patch: Partial<Member>) => Promise<void>;
  addContact: (contact: Omit<Contact, 'id' | 'verified'>) => Promise<boolean>;
  removeContact: (id: string) => Promise<void>;
  addReport: (report: Pick<SafetyReport, 'person' | 'role' | 'line' | 'reason'>) => Promise<boolean>;
  voteReport: (id: string) => Promise<void>;
  addComment: (id: string, text: string) => Promise<void>;
  flagReport: (id: string) => Promise<void>;
  updateSettings: (patch: Partial<SafetySettings>) => void;
  generateActivationKey: () => Promise<string | null>;
  startSOS: () => Promise<void>;
  cancelSOS: () => void;
  markAlertsRead: () => void;
  promptInstall: () => Promise<boolean>;
}

const AppContext = createContext<AppContextValue | null>(null);

function usePersistentState<T>(key: string, initialValue: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key);
      return saved ? (JSON.parse(saved) as T) : initialValue;
    } catch {
      return initialValue;
    }
  });

  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch { /* Storage can be unavailable in private browsing; the demo remains usable in memory. */ }
  }, [key, value]);

  return [value, setValue] as const;
}

const makeId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

function relativeTime(value: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

function mapUser(user: ApiUser): Member {
  return {
    id: user.id,
    username: user.username,
    line: user.metroLine as MetroLine,
    shift: user.shift.replace('_', ' ') as Shift,
    status: user.status === 'VERIFIED' ? 'Verified' : user.status === 'PENDING' ? 'Pending' : 'Deactivated',
    joined: new Date(user.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    lastActive: 'Now',
  };
}

function mapContact(contact: ApiContact): Contact {
  return { id: contact.id, name: contact.name, phone: contact.phone, relationship: contact.relationship ?? 'Other', verified: contact.verified };
}

function mapReport(report: ApiReport): SafetyReport {
  return {
    id: report.id,
    person: report.person,
    role: report.role ?? 'Not specified',
    line: report.metroLine,
    reason: report.reason,
    votes: report.votes,
    comments: report.comments.map((comment) => ({ id: comment.id, author: comment.author, text: comment.text, time: relativeTime(comment.createdAt) })),
    time: relativeTime(report.createdAt),
    escalated: report.escalated,
    voted: report.voted,
    flagged: report.flagged,
  };
}

function mapOfficer(officer: ApiOfficer): Officer {
  const category = officer.category.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()) as Officer['category'];
  return {
    id: officer.id,
    name: officer.name,
    rank: officer.rank,
    unit: officer.unit,
    designation: officer.designation,
    category,
    phone: officer.phone,
    email: officer.email,
    verified: `Verified ${new Date(officer.verifiedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`,
    sourceUrl: '',
  };
}

function getLocation(): Promise<{ latitude?: number; longitude?: number; accuracy?: number }> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) return resolve({});
    let settled = false;
    const finish = (value: { latitude?: number; longitude?: number; accuracy?: number }) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    navigator.geolocation.getCurrentPosition(
      (position) => finish({ latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy }),
      () => finish({}),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 },
    );
    window.setTimeout(() => finish({}), 8500);
  });
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [demoUser, setDemoUser] = usePersistentState<Member>('thrinetra:user', demoMember);
  const [demoContacts, setDemoContacts] = usePersistentState<Contact[]>('thrinetra:contacts', initialContacts);
  const [demoReports, setDemoReports] = usePersistentState<SafetyReport[]>('thrinetra:reports', initialReports);
  const [alerts, setAlerts] = usePersistentState<AppAlert[]>('thrinetra:alerts', initialAlerts);
  const [settings, setSettings] = usePersistentState<SafetySettings>('thrinetra:settings', defaultSettings);
  const [token, setToken] = useState<string | null>(() => getStoredAccessToken());
  const [liveUser, setLiveUser] = useState<Member | null>(() => token ? loadCachedMember() : null);
  const [liveContacts, setLiveContacts] = useState<Contact[]>([]);
  const [contactsReady, setContactsReady] = useState(false);
  const [liveReports, setLiveReports] = useState<SafetyReport[]>([]);
  const [liveOfficers, setLiveOfficers] = useState<Officer[]>([]);
  const [connection, setConnection] = useState<ConnectionState>(token ? 'connecting' : 'demo');
  const [socket, setSocket] = useState<Socket | null>(null);
  const [activationKey, setActivationKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [emergency, setEmergency] = useState<EmergencyState>({ active: false, stage: 'cancelled', startedAt: 0 });
  const toastTimer = useRef<number | undefined>(undefined);
  const emergencyTimers = useRef<number[]>([]);
  const emergencyActive = useRef(false);
  const socketRef = useRef<Socket | null>(null);

  // A saved token is live-intent even while /auth/me validates it. Falling back
  // to demo data here could simulate a safety action instead of sending it.
  const liveMode = Boolean(token);
  const user = liveUser ?? (token ? {
    id: 'session-loading', username: 'Loading…', line: 'Blue Line' as MetroLine,
    shift: 'B Shift' as Shift, status: 'Pending' as const, joined: '—', lastActive: '—',
  } : demoUser);
  const contacts = liveMode ? liveContacts : demoContacts;
  const reports = liveMode ? liveReports : demoReports;
  const officers = liveMode ? liveOfficers : demoOfficers;

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  const pushAlert = useCallback((alert: Omit<AppAlert, 'id' | 'time' | 'read'>) => {
    setAlerts((current) => [{ ...alert, id: makeId('alert'), time: 'Just now', read: false }, ...current]);
  }, [setAlerts]);

  const refreshReports = useCallback(async () => {
    if (!token) return;
    const result = await api.reports(token);
    setLiveReports(result.reports.map(mapReport));
  }, [token]);

  const refreshContacts = useCallback(async () => {
    if (!token) return;
    const result = await api.contacts(token);
    setLiveContacts(result.contacts.map(mapContact));
    setContactsReady(true);
  }, [token]);

  const refreshOfficers = useCallback(async () => {
    if (!token) return;
    const result = await api.officers(token);
    setLiveOfficers(result.officers.map(mapOfficer));
  }, [token]);

  useEffect(() => {
    const handler = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  useEffect(() => () => {
    window.clearTimeout(toastTimer.current);
    emergencyTimers.current.forEach(window.clearTimeout);
  }, []);

  useEffect(() => {
    const refreshed = (event: Event) => {
      const nextToken = (event as CustomEvent<{ token: string }>).detail?.token;
      if (nextToken) setToken(nextToken);
    };
    const expired = () => {
      getNativeBridge()?.clearMemberSession();
      setToken(null);
      setLiveUser(null);
      setLiveContacts([]);
      setContactsReady(false);
      setLiveReports([]);
      setLiveOfficers([]);
      setConnection('demo');
    };
    window.addEventListener('thrinetra:session-refreshed', refreshed);
    window.addEventListener('thrinetra:session-expired', expired);
    return () => {
      window.removeEventListener('thrinetra:session-refreshed', refreshed);
      window.removeEventListener('thrinetra:session-expired', expired);
    };
  }, []);

  useEffect(() => { setContactsReady(false); }, [token]);

  useEffect(() => {
    const bridge = getNativeBridge();
    if (!bridge) return;
    if (token && liveUser) bridge.syncMemberSession(token, liveUser.id, liveUser.username);
    else if (!token) bridge.clearMemberSession();
    // While a saved token is still being validated, keep the existing native
    // token/contact handoff so offline SOS does not lose its safety circle.
  }, [token, liveUser?.id, liveUser?.username]);

  useEffect(() => {
    const bridge = getNativeBridge();
    if (!bridge || !token || !contactsReady) return;
    bridge.syncTrustedContacts(JSON.stringify(liveContacts.map((contact) => ({ name: contact.name, phone: contact.phone }))));
  }, [token, contactsReady, liveContacts]);

  useEffect(() => {
    if (!token) {
      setConnection('demo');
      return;
    }
    let active = true;
    setConnection('connecting');
    api.me(token)
      .then(async (result) => {
        if (!active) return;
        if (result.user.role !== 'MEMBER') throw new Error('This is not a member account.');
        const member = mapUser(result.user);
        setLiveUser(member);
        cacheMember(member);
        await Promise.all([
          result.user.status === 'VERIFIED' ? refreshReports() : Promise.resolve(),
          refreshContacts(),
          refreshOfficers(),
        ]);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        if (cause instanceof ApiError && (cause.status === 0 || cause.status === 408 || cause.status === 429 || cause.status >= 500)) {
          setConnection('offline');
          showToast('The server is unavailable. Your saved session is still active.');
          return;
        }
        clearMemberSession();
        setToken(null);
        setLiveUser(null);
        setContactsReady(false);
        setConnection('demo');
        showToast('Your member session expired. Please sign in again.');
      });
    return () => { active = false; };
  }, [token, refreshReports, refreshContacts, refreshOfficers, showToast]);

  useEffect(() => {
    if (!token) return;
    const socket = io(socketUrl, { auth: { token }, transports: ['polling', 'websocket'] });
    socketRef.current = socket;
    setSocket(socket);
    socket.on('connect', () => {
      setConnection('live');
      void Promise.all([refreshReports(), refreshContacts(), refreshOfficers()]).catch(() => setConnection('offline'));
    });
    socket.on('disconnect', () => setConnection('offline'));
    socket.on('connect_error', () => setConnection('offline'));
    socket.on('reports:changed', () => { void refreshReports().catch(() => setConnection('offline')); });
    socket.on('contacts:changed', () => { void refreshContacts().catch(() => setConnection('offline')); });
    socket.on('officers:changed', () => { void refreshOfficers().catch(() => setConnection('offline')); });
    socket.on('sos:received', () => {
      pushAlert({ title: 'SOS received by server', message: 'Your emergency event was recorded. Contact delivery is not yet confirmed.', type: 'sos' });
    });
    socket.on('account:updated', (payload: { status?: string }) => {
      if (payload.status === 'DEACTIVATED') {
        clearMemberSession();
        setToken(null);
        setLiveUser(null);
        showToast('Your account was deactivated by an administrator.');
        return;
      }
      if (payload.status === 'VERIFIED' || payload.status === 'PENDING') {
        setLiveUser((current) => {
          if (!current) return current;
          const next = { ...current, status: payload.status === 'VERIFIED' ? 'Verified' as const : 'Pending' as const };
          cacheMember(next);
          return next;
        });
        if (payload.status === 'VERIFIED') {
          void Promise.all([refreshReports(), refreshOfficers()]).catch(() => setConnection('offline'));
          showToast('Your account is verified. The member network is now available.');
        }
      }
    });
    return () => {
      socket.disconnect();
      socketRef.current = null;
      setSocket(null);
    };
  }, [token, refreshReports, refreshContacts, pushAlert, showToast]);

  const login = useCallback(async (username: string, password: string) => {
    const result = await api.login(username.trim(), password);
    if (result.user.role !== 'MEMBER') throw new Error('Use the separate administrator sign-in.');
    const member = mapUser(result.user);
    saveMemberSession(result.token, result.refreshToken, member);
    setLiveUser(member);
    setToken(result.token);
    showToast(`Welcome back, ${result.user.username.split(' ')[0]}.`);
  }, [showToast]);

  const register = useCallback(async (username: string, password: string, line: MetroLine, key: string) => {
    const result = await api.register({ username: username.trim(), password, metroLine: line, activationKey: key.trim().toUpperCase() });
    const member = mapUser(result.user);
    saveMemberSession(result.token, result.refreshToken, member);
    setLiveUser(member);
    setToken(result.token);
    showToast('Account created. Your member network is ready.');
  }, [showToast]);

  const logout = useCallback(() => {
    const refreshToken = getStoredRefreshToken();
    if (refreshToken) void api.logout(refreshToken).catch(() => undefined);
    getNativeBridge()?.clearMemberSession();
    clearMemberSession();
    setToken(null);
    setLiveUser(null);
    setLiveContacts([]);
    setContactsReady(false);
    setLiveReports([]);
    setLiveOfficers([]);
    setDemoUser({ ...demoMember, id: 'guest', username: 'Guest', status: 'Pending' });
    showToast('You have been signed out.');
  }, [setDemoUser, showToast]);

  const updateUser = useCallback(async (patch: Partial<Member>) => {
    if (liveMode) {
      if (!token) throw new Error('Your session is still loading. Please try again.');
      if (patch.shift) {
        const shift = patch.shift.toUpperCase().replace(/\s+/g, '_') as 'A_SHIFT' | 'B_SHIFT' | 'C_SHIFT';
        const result = await api.updateShift(token, shift);
        const next = mapUser(result.user);
        setLiveUser(next);
        cacheMember(next);
        return;
      }
      setLiveUser((current) => current ? { ...current, ...patch } : current);
      return;
    }
    setDemoUser((current) => ({ ...current, ...patch }));
  }, [liveMode, token, setDemoUser]);

  const addContact = useCallback(async (contact: Omit<Contact, 'id' | 'verified'>) => {
    if (liveMode && token) {
      try {
        const result = await api.addContact(token, contact);
        setLiveContacts((current) => [...current, mapContact(result.contact)]);
        showToast(`${contact.name} was added. Verify the number before relying on it.`);
        return true;
      } catch (cause) {
        showToast(cause instanceof Error ? cause.message : 'Could not add trusted contact.');
        return false;
      }
    }
    if (demoContacts.length >= 4) {
      showToast('You can add up to four trusted contacts.');
      return false;
    }
    setDemoContacts((current) => [...current, { ...contact, id: makeId('contact'), verified: false }]);
    showToast(`${contact.name} was added. Verify the number before relying on it.`);
    return true;
  }, [liveMode, token, demoContacts.length, setDemoContacts, showToast]);

  const removeContact = useCallback(async (id: string) => {
    if (liveMode && token) {
      try {
        await api.deleteContact(token, id);
        setLiveContacts((current) => current.filter((contact) => contact.id !== id));
        showToast('Trusted contact removed.');
      } catch (cause) { showToast(cause instanceof Error ? cause.message : 'Could not remove contact.'); }
      return;
    }
    setDemoContacts((current) => current.filter((contact) => contact.id !== id));
    showToast('Trusted contact removed.');
  }, [liveMode, token, setDemoContacts, showToast]);

  const addReport = useCallback(async (report: Pick<SafetyReport, 'person' | 'role' | 'line' | 'reason'>) => {
    if (liveMode && token) {
      try {
        await api.addReport(token, { person: report.person, role: report.role, metroLine: report.line, reason: report.reason });
        await refreshReports();
        pushAlert({ title: 'Anonymous report published', message: 'Your report is visible to eligible verified members.', type: 'report' });
        showToast('Report published anonymously. Please include only factual information.');
        return true;
      } catch (cause) {
        showToast(cause instanceof Error ? cause.message : 'Could not publish report.');
        return false;
      }
    }
    setDemoReports((current) => [{ ...report, id: makeId('report'), votes: 1, comments: [], time: 'Just now', escalated: false, voted: true }, ...current]);
    pushAlert({ title: 'Anonymous report published', message: 'Your report is visible to eligible verified members.', type: 'report' });
    showToast('Report published anonymously. Please include only factual information.');
    return true;
  }, [liveMode, token, refreshReports, pushAlert, setDemoReports, showToast]);

  const voteReport = useCallback(async (id: string) => {
    if (liveMode && token) {
      try {
        await api.voteReport(token, id);
        await refreshReports();
      } catch (cause) { showToast(cause instanceof Error ? cause.message : 'Could not record vote.'); }
      return;
    }
    setDemoReports((current) => current.map((report) => {
      if (report.id !== id || report.voted) return report;
      const votes = report.votes + 1;
      if (votes === 6 && !report.escalated) {
        pushAlert({ title: 'Red Flag threshold reached', message: 'Six verified members supported a report. It has been queued for authorized review.', type: 'report' });
        showToast('Threshold reached. The concern was escalated for authorized review.');
      }
      return { ...report, votes, voted: true, escalated: report.escalated || votes >= 6 };
    }));
  }, [liveMode, token, refreshReports, pushAlert, setDemoReports, showToast]);

  const addComment = useCallback(async (id: string, text: string) => {
    if (!text.trim()) return;
    if (liveMode && token) {
      try {
        await api.addComment(token, id, text.trim());
        await refreshReports();
        showToast('Your anonymous comment was added.');
      } catch (cause) { showToast(cause instanceof Error ? cause.message : 'Could not add comment.'); }
      return;
    }
    setDemoReports((current) => current.map((report) => report.id === id ? { ...report, comments: [...report.comments, { id: makeId('comment'), author: 'You · Verified member', text: text.trim(), time: 'Just now' }] } : report));
    showToast('Your anonymous comment was added.');
  }, [liveMode, token, refreshReports, setDemoReports, showToast]);

  const flagReport = useCallback(async (id: string) => {
    if (liveMode && token) {
      try {
        await api.flagReport(token, id);
        await refreshReports();
        showToast('Content flagged for authorized review. Thank you for helping keep the board safe.');
      } catch (cause) { showToast(cause instanceof Error ? cause.message : 'Could not flag report.'); }
      return;
    }
    setDemoReports((current) => current.map((report) => report.id === id ? { ...report, flagged: true } : report));
    showToast('Content flagged for authorized review. Thank you for helping keep the board safe.');
  }, [liveMode, token, refreshReports, setDemoReports, showToast]);

  const updateSettings = useCallback((patch: Partial<SafetySettings>) => {
    setSettings((current) => ({ ...current, ...patch }));
    showToast('Safety settings updated.');
  }, [setSettings, showToast]);

  const generateActivationKey = useCallback(async () => {
    if (liveMode && token) {
      try {
        const result = await api.activationKey(token);
        setActivationKey(result.key);
        showToast('Activation key generated. It is valid for 30 seconds and can be used once.');
        return result.key;
      } catch (cause) {
        showToast(cause instanceof Error ? cause.message : 'Could not generate activation key.');
        return null;
      }
    }
    const key = `THRIN-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    setActivationKey(key);
    showToast('Activation key generated. It is valid for 30 seconds and can be used once.');
    return key;
  }, [liveMode, token, showToast]);

  const startSOS = useCallback(async () => {
    // The SOS modal has both a countdown and an explicit Send now action. Guard
    // synchronously so rapid taps/countdown callbacks cannot create duplicate events.
    if (emergencyActive.current) return;
    emergencyActive.current = true;
    emergencyTimers.current.forEach(window.clearTimeout);
    setEmergency({ active: true, stage: 'locating', startedAt: Date.now() });
    pushAlert({ title: 'SOS activated', message: liveMode ? 'Location lookup started and the backend receipt is being requested.' : 'Location lookup started and trusted contacts are being alerted in this simulation.', type: 'sos' });
    if ('vibrate' in navigator) navigator.vibrate?.([300, 150, 300, 150, 600]);

    const nativeBridge = getNativeBridge();
    if (nativeBridge) {
      try {
        if (!nativeBridge.triggerNativeSos('manual')) throw new Error('Android could not accept the SOS.');
        setEmergency((current) => current.active ? { ...current, stage: 'sending' } : current);
        pushAlert({ title: 'Android SOS activated', message: 'Android is acquiring your location and handing the SOS to SMS and the backend queue.', type: 'sos' });
        showToast('Android SOS activated. Location and trusted-contact SMS are being processed.');
        emergencyTimers.current = [window.setTimeout(() => {
          setEmergency((current) => current.active ? { ...current, stage: 'delivered' } : current);
        }, 2_500)];
      } catch (cause) {
        emergencyActive.current = false;
        setEmergency((current) => ({ ...current, active: false, stage: 'cancelled' }));
        showToast(cause instanceof Error ? `Android SOS failed: ${cause.message} Call 112 if you are in danger.` : 'Android SOS failed. Call 112 if you are in danger.');
      }
      return;
    }

    if (liveMode && token) {
      try {
        const location = await getLocation();
        setEmergency((current) => current.active ? { ...current, stage: 'sending' } : current);
        const eventId = globalThis.crypto?.randomUUID?.() ?? makeId('sos');
        const result = await api.sos(token, { eventId, ...location, triggerSource: 'manual' });
        setEmergency((current) => current.active ? { ...current, stage: 'delivered' } : current);
        pushAlert({ title: 'SOS received by server', message: `${result.delivery.contactsAttempted} contacts were identified. Delivery is not confirmed.`, type: 'sos' });
        showToast('SOS server receipt recorded. Contact delivery is not confirmed.');
      } catch (cause) {
        emergencyActive.current = false;
        setEmergency((current) => ({ ...current, active: false, stage: 'cancelled' }));
        showToast(cause instanceof Error ? `SOS receipt failed: ${cause.message} Call 112 if you are in danger.` : 'SOS receipt failed. Call 112 if you are in danger.');
      }
      return;
    }

    emergencyTimers.current = [
      window.setTimeout(() => setEmergency((current) => current.active ? { ...current, stage: 'sending' } : current), 1400),
      window.setTimeout(() => {
        setEmergency((current) => current.active ? { ...current, stage: 'delivered' } : current);
        showToast(`Demo alert simulated for ${demoContacts.length} trusted contact${demoContacts.length === 1 ? '' : 's'}. Real delivery requires the Android SMS/backend integration.`);
      }, 3200),
    ];
  }, [liveMode, token, pushAlert, showToast, demoContacts.length]);

  const cancelSOS = useCallback(() => {
    emergencyActive.current = false;
    emergencyTimers.current.forEach(window.clearTimeout);
    setEmergency((current) => ({ ...current, active: false, stage: 'cancelled' }));
    showToast(liveMode ? 'SOS screen closed. A server receipt, if already sent, cannot be recalled.' : 'SOS cancelled. No further demo updates will be sent.');
  }, [liveMode, showToast]);

  const markAlertsRead = useCallback(() => {
    setAlerts((current) => current.map((alert) => ({ ...alert, read: true })));
  }, [setAlerts]);

  const promptInstall = useCallback(async () => {
    if (!installPrompt) return false;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      showToast('THRINETRA is being installed on your device.');
      setInstallPrompt(null);
      return true;
    }
    return false;
  }, [installPrompt, showToast]);

  const unreadAlerts = alerts.filter((alert) => !alert.read).length;

  const value = useMemo<AppContextValue>(() => ({
    user, contacts, reports, officers, alerts, settings, activationKey, emergency, toast, installPrompt, unreadAlerts,
    liveMode, connection, socket, showToast, refreshReports, login, register, logout, updateUser, addContact, removeContact, addReport,
    voteReport, addComment, flagReport, updateSettings, generateActivationKey, startSOS, cancelSOS, markAlertsRead, promptInstall,
  }), [user, contacts, reports, officers, alerts, settings, activationKey, emergency, toast, installPrompt, unreadAlerts, liveMode, connection, socket, showToast, refreshReports, login, register, logout, updateUser, addContact, removeContact, addReport, voteReport, addComment, flagReport, updateSettings, generateActivationKey, startSOS, cancelSOS, markAlertsRead, promptInstall]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider');
  return context;
}
