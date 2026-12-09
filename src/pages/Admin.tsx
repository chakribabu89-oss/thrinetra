import {
  Activity,
  ArrowLeft,
  BarChart3,
  Bell,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Clock3,
  Copy,
  Download,
  Flag,
  KeyRound,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Pencil,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Siren,
  Smartphone,
  Trash2,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { io, type Socket } from 'socket.io-client';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandLockup } from '../components/Brand';
import { Modal, StatusPill } from '../components/UI';
import { useAdminAuth } from '../context/AdminAuthContext';
import {
  ApiError,
  api,
  socketUrl,
  type ApiActivationKey,
  type ApiAdminMember,
  type ApiAdminReport,
  type ApiAuditLog,
  type ApiBroadcastResult,
  type ApiOfficer,
  type ApiPushStatus,
  type ApiSosEvent,
  type OfficerInput,
} from '../lib/api';

type Tab = 'Overview' | 'Members' | 'Reports' | 'Access codes' | 'Officers' | 'SOS alerts' | 'Audit log' | 'Notifications';

const tabs: { label: Tab; icon: typeof LayoutDashboard; description: string }[] = [
  { label: 'Overview', icon: LayoutDashboard, description: 'Live safety summary' },
  { label: 'Members', icon: Users, description: 'Accounts and verification' },
  { label: 'Reports', icon: Flag, description: 'Red Flag moderation' },
  { label: 'Access codes', icon: KeyRound, description: 'Generate invitation codes' },
  { label: 'Officers', icon: UserCheck, description: 'Official contact directory' },
  { label: 'SOS alerts', icon: Siren, description: 'Emergency server receipts' },
  { label: 'Audit log', icon: Activity, description: 'Protected security history' },
  { label: 'Notifications', icon: Bell, description: 'Push alerts to installed apps' },
];

const emptyOfficer: OfficerInput = { name: '', rank: '', unit: '', designation: '', category: 'EMERGENCY', phone: '', email: '', active: true };

function dateTime(value: string) {
  return new Date(value).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function statusTone(status: string) {
  return status === 'VERIFIED' ? 'green' : status === 'PENDING' ? 'gold' : 'red';
}

function keyStatus(key: ApiActivationKey) {
  if (key.usedAt) return 'Used';
  return new Date(key.expiresAt).getTime() < Date.now() ? 'Expired' : 'Active';
}

export default function Admin() {
  const { session, logout } = useAdminAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('Overview');
  const [query, setQuery] = useState('');
  const [members, setMembers] = useState<ApiAdminMember[]>([]);
  const [reports, setReports] = useState<ApiAdminReport[]>([]);
  const [keys, setKeys] = useState<ApiActivationKey[]>([]);
  const [officers, setOfficers] = useState<ApiOfficer[]>([]);
  const [sosEvents, setSosEvents] = useState<ApiSosEvent[]>([]);
  const [logs, setLogs] = useState<ApiAuditLog[]>([]);
  const [pushStatus, setPushStatus] = useState<ApiPushStatus>({ activeDevices: 0, pushConfigured: false, devices: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [live, setLive] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [officerOpen, setOfficerOpen] = useState(false);
  const [editingOfficer, setEditingOfficer] = useState<ApiOfficer | null>(null);
  const [officerForm, setOfficerForm] = useState<OfficerInput>(emptyOfficer);
  const [formError, setFormError] = useState('');
  const [newKey, setNewKey] = useState<{ key: string; expiresAt: string } | null>(null);
  const [keyHours, setKeyHours] = useState(24);
  const [copiedKey, setCopiedKey] = useState(false);
  const [pushTitle, setPushTitle] = useState('');
  const [pushBody, setPushBody] = useState('');
  const [pushResult, setPushResult] = useState<ApiBroadcastResult | null>(null);
  const [pushError, setPushError] = useState('');
  const socketRef = useRef<Socket | null>(null);
  const refreshTimer = useRef<number | undefined>(undefined);

  const refresh = useCallback(async () => {
    if (!session) return;
    try {
      const [memberData, reportData, keyData, officerData, sosData, logData, pushData] = await Promise.all([
        api.adminMembers(session.token),
        api.adminReports(session.token),
        api.adminKeys(session.token),
        api.adminOfficers(session.token),
        api.adminSosEvents(session.token),
        api.adminAuditLogs(session.token),
        api.adminPushStatus(session.token),
      ]);
      setMembers(memberData.members);
      setReports(reportData.reports);
      setKeys(keyData.keys);
      setOfficers(officerData.officers);
      setSosEvents(sosData.events);
      setLogs(logData.logs);
      setPushStatus(pushData);
      setError('');
      setLastUpdated(new Date());
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        logout();
        navigate('/admin/login', { replace: true });
        return;
      }
      setError(cause instanceof Error ? cause.message : 'Could not load administrator data.');
    } finally {
      setLoading(false);
    }
  }, [session, logout, navigate]);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    if (!session) return;
    const socket = io(socketUrl, { auth: { token: session.token }, transports: ['polling', 'websocket'] });
    socketRef.current = socket;
    socket.on('connect', () => setLive(true));
    socket.on('disconnect', () => setLive(false));
    socket.on('connect_error', () => setLive(false));
    socket.onAny((event) => {
      if (!event.startsWith('admin:') && !event.startsWith('reports:') && !event.startsWith('officers:') && event !== 'sos:received' && event !== 'report:escalated') return;
      window.clearTimeout(refreshTimer.current);
      refreshTimer.current = window.setTimeout(() => void refresh(), 250);
    });
    return () => {
      window.clearTimeout(refreshTimer.current);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [session, refresh]);

  const filteredMembers = useMemo(() => members.filter((member) => `${member.username} ${member.metroLine} ${member.status}`.toLowerCase().includes(query.toLowerCase())), [members, query]);
  const verifiedCount = members.filter((member) => member.status === 'VERIFIED').length;
  const pendingCount = members.filter((member) => member.status === 'PENDING').length;
  const escalatedCount = reports.filter((report) => report.escalated).length;

  const handleLogout = () => {
    logout();
    navigate('/admin/login', { replace: true });
  };

  const changeMemberStatus = async (member: ApiAdminMember, status: ApiAdminMember['status']) => {
    if (!session) return;
    setBusyId(member.id);
    try {
      await api.updateMemberStatus(session.token, member.id, status);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Member update failed.');
    } finally {
      setBusyId(null);
    }
  };

  const generateKey = async () => {
    if (!session) return;
    setBusyId('generate-key');
    setError('');
    try {
      const result = await api.adminCreateActivationKey(session.token, keyHours);
      setNewKey(result);
      setCopiedKey(false);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not generate an access code.');
    } finally {
      setBusyId(null);
    }
  };

  const copyKey = async () => {
    if (!newKey) return;
    try {
      await navigator.clipboard.writeText(newKey.key);
      setCopiedKey(true);
      window.setTimeout(() => setCopiedKey(false), 1800);
    } catch {
      setError('Could not copy automatically. Select the code and copy it manually.');
    }
  };

  const sendBroadcast = async (event: FormEvent) => {
    event.preventDefault();
    if (!session) return;
    if (!window.confirm('Send this notification to every active installed THRINETRA app?')) return;
    setBusyId('broadcast');
    setPushError('');
    setPushResult(null);
    try {
      const result = await api.adminBroadcast(session.token, { title: pushTitle.trim(), body: pushBody.trim() });
      setPushResult(result);
      setPushTitle('');
      setPushBody('');
      await refresh();
    } catch (cause) {
      setPushError(cause instanceof Error ? cause.message : 'Could not send the notification.');
    } finally {
      setBusyId(null);
    }
  };

  const openOfficerForm = (officer: ApiOfficer | null = null) => {
    setEditingOfficer(officer);
    setFormError('');
    setOfficerForm(officer ? {
      name: officer.name,
      rank: officer.rank,
      unit: officer.unit,
      designation: officer.designation,
      category: officer.category,
      phone: officer.phone,
      email: officer.email,
      active: officer.active,
    } : emptyOfficer);
    setOfficerOpen(true);
  };

  const submitOfficer = async (event: FormEvent) => {
    event.preventDefault();
    if (!session) return;
    setFormError('');
    setBusyId('officer-form');
    try {
      if (editingOfficer) await api.updateOfficer(session.token, editingOfficer.id, officerForm);
      else await api.createOfficer(session.token, officerForm);
      setOfficerOpen(false);
      await refresh();
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Officer save failed.');
    } finally {
      setBusyId(null);
    }
  };

  const deactivateOfficer = async (officer: ApiOfficer) => {
    if (!session || !window.confirm(`Deactivate ${officer.name}? Members will no longer see this contact.`)) return;
    setBusyId(officer.id);
    try {
      await api.deactivateOfficer(session.token, officer.id);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Officer update failed.');
    } finally {
      setBusyId(null);
    }
  };

  const exportSummary = () => {
    const rows = [
      ['THRINETRA administrator summary', new Date().toISOString()],
      ['Administrator', session?.user.username ?? ''],
      ['Total members', members.length],
      ['Verified members', verifiedCount],
      ['Pending members', pendingCount],
      ['Reports', reports.length],
      ['Escalated reports', escalatedCount],
      ['SOS server receipts', sosEvents.length],
      ['Active officers', officers.filter((officer) => officer.active).length],
    ];
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `thrinetra-admin-summary-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !lastUpdated) {
    return <div className="admin-loading"><BrandLockup light /><LoaderCircle className="spin" size={28} /><p>Loading your secure administrator workspace…</p></div>;
  }

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <BrandLockup light compact to="/" />
        <div className="admin-role"><ShieldCheck size={16} /><span>{session?.user.username ?? 'Administrator'}</span></div>
        <nav aria-label="Administrator sections">
          {tabs.map(({ label, icon: Icon, description }) => (
            <button key={label} className={tab === label ? 'active' : ''} onClick={() => setTab(label)} title={description} aria-current={tab === label ? 'page' : undefined}>
              <span className="admin-nav-icon"><Icon size={18} /></span>
              <span className="admin-nav-copy"><strong>{label}</strong><small>{description}</small></span>
              {label === 'Reports' && escalatedCount > 0 && <span className="admin-nav-badge">{escalatedCount}</span>}
            </button>
          ))}
        </nav>
        <div className="admin-sidebar-bottom">
          <Link to="/app/home"><ArrowLeft size={17} /> Member app</Link>
          <button onClick={handleLogout}><LogOut size={17} /> Sign out</button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <div><span className="eyebrow">THRINETRA CONTROL CENTRE</span><h1>{tab}</h1></div>
          <div className="admin-top-actions">
            <span className={`admin-environment ${live ? 'is-live' : ''}`}><i /> {live ? 'Live database connected' : 'Reconnecting…'}</span>
            <button className="icon-button" onClick={() => void refresh()} aria-label="Refresh administrator data"><RefreshCw size={18} className={loading ? 'spin' : ''} /></button>
            <button className="icon-button" aria-label="Export summary" onClick={exportSummary}><Download size={18} /></button>
            <button className="admin-logout" onClick={handleLogout} aria-label="Log out"><LogOut size={16} /><span>Log out</span></button>
            <span className="avatar avatar-gold" title={session?.user.username}>{session?.user.username.slice(0, 2).toUpperCase()}</span>
          </div>
        </header>

        {error && <div className="admin-error" role="alert"><CircleAlert size={17} /><span>{error}</span><button onClick={() => void refresh()}>Retry</button></div>}

        {tab === 'Overview' && <>
          <section className="admin-welcome">
            <div><StatusPill tone="green"><ShieldCheck size={12} /> Authorized administrator</StatusPill><h2>Welcome, {session?.user.username}.</h2><p>Live PostgreSQL records and Socket.IO updates. Last refreshed {lastUpdated ? dateTime(lastUpdated.toISOString()) : '—'}.</p></div>
            <button className="button button-secondary" onClick={exportSummary}><Download size={17} /> Export summary</button>
          </section>
          <section className="admin-quick-actions">
            <button onClick={() => setTab('Access codes')}><span className="stat-icon gold"><KeyRound size={21} /></span><span><strong>Generate access code</strong><small>Invite a new verified member</small></span><ChevronRight size={18} /></button>
            <button onClick={() => setTab('Notifications')}><span className="stat-icon blue"><Bell size={21} /></span><span><strong>Send push notification</strong><small>Reach every installed THRINETRA app</small></span><ChevronRight size={18} /></button>
          </section>
          <section className="admin-stats">
            <article><span className="stat-icon gold"><Users size={22} /></span><div><small>Registered members</small><strong>{members.length}</strong><p>Invited members activate immediately</p></div></article>
            <article><span className="stat-icon green"><ShieldCheck size={22} /></span><div><small>Verified members</small><strong>{verifiedCount}</strong><p>{members.length ? Math.round(verifiedCount / members.length * 100) : 0}% verification rate</p></div></article>
            <article><span className="stat-icon red"><Flag size={22} /></span><div><small>Red Flag reports</small><strong>{reports.length}</strong><p><b>{escalatedCount}</b> escalated for review</p></div></article>
            <article><span className="stat-icon blue"><Siren size={22} /></span><div><small>SOS server receipts</small><strong>{sosEvents.length}</strong><p>{sosEvents.filter((event) => event.confirmed > 0).length} with contact confirmation</p></div></article>
          </section>
          <section className="admin-grid-two">
            <article className="admin-panel"><div className="admin-panel-head"><div><h3>Member status</h3><p>Current account distribution</p></div><BarChart3 size={19} /></div><div className="admin-status-bars">{[{ label: 'Verified', value: verifiedCount, tone: 'green' }, { label: 'Pending', value: pendingCount, tone: 'gold' }, { label: 'Deactivated', value: members.filter((member) => member.status === 'DEACTIVATED').length, tone: 'red' }].map((item) => <div key={item.label}><span>{item.label}</span><div><i className={item.tone} style={{ width: `${members.length ? item.value / members.length * 100 : 0}%` }} /></div><strong>{item.value}</strong></div>)}</div></article>
            <article className="admin-panel"><div className="admin-panel-head"><div><h3>Latest activity</h3><p>Protected audit trail</p></div><Radio size={19} /></div><div className="activity-list">{logs.slice(0, 4).map((log) => <div key={log.id}><span className="activity-dot gold" /><p><strong>{log.action.replace(/_/g, ' ').toLowerCase()}</strong><small>{log.actor?.username ?? 'System'} · {dateTime(log.createdAt)}</small></p></div>)}{logs.length === 0 && <p className="admin-empty-copy">No audit activity yet.</p>}</div></article>
          </section>
          <section className="admin-panel">
            <div className="admin-panel-head"><div><h3>Recent members</h3><p>Verification and invitation status</p></div><button className="text-button" onClick={() => setTab('Members')}>View all <ChevronRight size={15} /></button></div>
            <div className="table-wrap"><table className="admin-table recent-members-table"><thead><tr><th>Member</th><th>Metro line</th><th>Status</th><th>Invited by</th><th>Joined</th></tr></thead><tbody>{members.slice(0, 5).map((member) => <tr key={member.id}><td data-label="Member"><div className="table-user"><span className="avatar avatar-small">{member.username[0]}</span><strong>{member.username}</strong></div></td><td data-label="Metro line">{member.metroLine}</td><td data-label="Status"><StatusPill tone={statusTone(member.status)}>{member.status}</StatusPill></td><td data-label="Invited by">{member.invitedBy?.username ?? 'Founding member'}</td><td data-label="Joined">{dateTime(member.createdAt)}</td></tr>)}</tbody></table></div>
          </section>
        </>}

        {tab === 'Members' && <section className="admin-panel">
          <div className="admin-panel-head"><div><h3>Member management</h3><p>Search, verify and deactivate accounts. Deactivation revokes live sessions.</p></div><div className="admin-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search members" /></div></div>
          <div className="table-wrap"><table className="admin-table members-table"><thead><tr><th>Member</th><th>Line / shift</th><th>Status</th><th>Invited by</th><th>Joined</th><th>Actions</th></tr></thead><tbody>{filteredMembers.map((member) => <tr key={member.id}><td data-label="Member"><div className="table-user"><span className="avatar avatar-small">{member.username[0]}</span><div><strong>{member.username}</strong><small>{member.role}</small></div></div></td><td data-label="Line / shift">{member.metroLine}<small className="table-sub">{member.shift.replace('_', ' ')}</small></td><td data-label="Status"><StatusPill tone={statusTone(member.status)}>{member.status}</StatusPill></td><td data-label="Invited by">{member.invitedBy?.username ?? 'Founding member'}</td><td data-label="Joined">{dateTime(member.createdAt)}</td><td data-label="Actions"><div className="table-actions">{member.status !== 'VERIFIED' && <button title="Verify member" aria-label={`Verify ${member.username}`} disabled={busyId === member.id} onClick={() => void changeMemberStatus(member, 'VERIFIED')}><CheckCircle2 size={16} /></button>}{member.status !== 'DEACTIVATED' && <button title="Deactivate member" aria-label={`Deactivate ${member.username}`} disabled={busyId === member.id || member.id === session?.user.id} onClick={() => void changeMemberStatus(member, 'DEACTIVATED')}><XCircle size={16} /></button>}</div></td></tr>)}</tbody></table></div>
          {filteredMembers.length === 0 && <div className="admin-empty"><Search size={28} /><p>No members match this search.</p></div>}
        </section>}

        {tab === 'Reports' && <section className="admin-panel">
          <div className="admin-panel-head"><div><h3>Red Flag moderation</h3><p>Reports publish immediately. Monitor flags, votes, comments and escalation events.</p></div><StatusPill tone="red"><ShieldCheck size={12} /> Protected audit access</StatusPill></div>
          <div className="admin-report-list">{reports.map((report) => <article key={report.id}><div className="admin-report-icon"><Flag size={20} /></div><div><div><strong>{report.person}</strong><StatusPill tone={report.escalated ? 'red' : 'gold'}>{report.escalated ? 'Escalated' : 'Monitoring'}</StatusPill>{report.flagged && <StatusPill tone="red">Flagged</StatusPill>}</div><p>{report.reason}</p><small>{report.votes.length} verified votes · {report.comments.length} comments · {report.metroLine} · {dateTime(report.createdAt)}</small><small className="admin-protected-author">Protected author record: {report.author?.username ?? 'Unavailable'}</small></div><button className="button button-secondary button-small" onClick={() => setTab('Audit log')}>Review audit</button></article>)}{reports.length === 0 && <div className="admin-empty"><Flag size={28} /><p>No reports have been published.</p></div>}</div>
        </section>}

        {tab === 'Access codes' && <section className="admin-panel">
          <div className="admin-panel-head"><div><h3>Access code generator</h3><p>Create a single-use invitation code and share it with the person joining THRINETRA.</p></div><KeyRound size={20} /></div>
          <div className="admin-code-generator">
            <div className="admin-code-controls">
              <label className="field"><span>Code validity</span><div className="input-wrap"><Clock3 size={16} /><select value={keyHours} onChange={(event) => setKeyHours(Number(event.target.value))}><option value={1}>1 hour</option><option value={24}>24 hours</option><option value={72}>3 days</option><option value={168}>7 days</option></select></div></label>
              <button className="button button-primary" disabled={busyId === 'generate-key'} onClick={() => void generateKey()}>{busyId === 'generate-key' ? <LoaderCircle size={16} className="spin" /> : <KeyRound size={16} />} Generate code</button>
            </div>
            {newKey && <div className="generated-code"><div><small>New single-use code</small><code>{newKey.key}</code><span>Expires {dateTime(newKey.expiresAt)}</span></div><button className="button button-secondary button-small" onClick={() => void copyKey()}>{copiedKey ? <CheckCircle2 size={16} /> : <Copy size={16} />}{copiedKey ? 'Copied' : 'Copy code'}</button></div>}
          </div>
          <div className="table-wrap"><table className="admin-table keys-table"><thead><tr><th>Key</th><th>Generated by</th><th>Generated</th><th>Status</th><th>Used by</th></tr></thead><tbody>{keys.map((key) => { const status = keyStatus(key); return <tr key={key.id}><td data-label="Key"><code>{key.key}</code></td><td data-label="Generated by">{key.createdBy.username}</td><td data-label="Generated">{dateTime(key.createdAt)}</td><td data-label="Status"><StatusPill tone={status === 'Used' ? 'green' : status === 'Active' ? 'gold' : 'muted'}>{status}</StatusPill></td><td data-label="Used by">{key.usedBy?.username ?? '—'}</td></tr>; })}</tbody></table></div>
          {keys.length === 0 && <div className="admin-empty"><KeyRound size={28} /><p>No access codes have been generated yet.</p></div>}
        </section>}

        {tab === 'Officers' && <section className="admin-panel">
          <div className="admin-panel-head"><div><h3>Official officer directory</h3><p>Maintain verified complaint and emergency contacts.</p></div><button className="button button-primary button-small" onClick={() => openOfficerForm()}><UserCheck size={16} /> Add officer</button></div>
          <div className="admin-officer-grid">{officers.map((officer) => <article key={officer.id} className={!officer.active ? 'inactive' : ''}><span className="officer-avatar"><UserCheck size={23} /></span><div><strong>{officer.name}</strong><p>{officer.rank}</p><small>{officer.unit}</small><StatusPill tone={officer.active ? 'green' : 'muted'}>{officer.active ? 'Active' : 'Deactivated'}</StatusPill></div><div className="officer-admin-actions"><button className="icon-button" onClick={() => openOfficerForm(officer)} aria-label={`Edit ${officer.name}`}><Pencil size={15} /></button>{officer.active && <button className="icon-button danger-icon" disabled={busyId === officer.id} onClick={() => void deactivateOfficer(officer)} aria-label={`Deactivate ${officer.name}`}><Trash2 size={15} /></button>}</div></article>)}{officers.length === 0 && <div className="admin-empty"><UserCheck size={28} /><p>No officer contacts yet.</p></div>}</div>
        </section>}

        {tab === 'SOS alerts' && <section className="admin-panel">
          <div className="admin-panel-head"><div><h3>SOS server receipts</h3><p>Live emergency events received by the backend. Receipt is not proof of contact delivery.</p></div><StatusPill tone={live ? 'green' : 'gold'}><Radio size={12} /> {live ? 'Live' : 'Reconnecting'}</StatusPill></div>
          <div className="admin-sos-list">{sosEvents.map((event) => <article key={event.id}><span className="admin-report-icon"><Siren size={20} /></span><div><strong>{event.user.username}</strong><p>{event.user.metroLine} · {event.station ?? 'Station not supplied'}</p><small>{dateTime(event.createdAt)} · {event.status}</small></div><div className="admin-sos-counts"><span><strong>{event.contacted}</strong> attempted</span><span><strong>{event.confirmed}</strong> confirmed</span></div></article>)}{sosEvents.length === 0 && <div className="admin-empty"><Siren size={28} /><p>No SOS server receipts yet.</p></div>}</div>
        </section>}

        {tab === 'Audit log' && <section className="admin-panel">
          <div className="admin-panel-head"><div><h3>Protected audit logs</h3><p>Administrator and member security actions, newest first.</p></div><ShieldCheck size={20} /></div>
          <div className="table-wrap"><table className="admin-table audit-table"><thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>Record</th></tr></thead><tbody>{logs.map((log) => <tr key={log.id}><td data-label="Time">{dateTime(log.createdAt)}</td><td data-label="Actor">{log.actor?.username ?? 'System'}</td><td data-label="Action">{log.action.replace(/_/g, ' ')}</td><td data-label="Entity">{log.entity}</td><td data-label="Record"><code>{log.entityId ?? '—'}</code></td></tr>)}</tbody></table></div>
          {logs.length === 0 && <div className="admin-empty"><Activity size={28} /><p>No audit records yet.</p></div>}
        </section>}

        {tab === 'Notifications' && <section className="admin-panel">
          <div className="admin-panel-head"><div><h3>Push notification centre</h3><p>Send an official THRINETRA alert to every active installed app.</p></div><StatusPill tone={pushStatus.pushConfigured ? 'green' : 'red'}><Smartphone size={12} /> {pushStatus.activeDevices} active device{pushStatus.activeDevices === 1 ? '' : 's'}</StatusPill></div>
          {!pushStatus.pushConfigured && <div className="admin-inline-warning"><CircleAlert size={17} /><span>Server push is not configured. Add the Firebase service-account environment variables before sending.</span></div>}
          <div className="admin-broadcast-grid">
            <form className="admin-broadcast-form" onSubmit={sendBroadcast}>
              <label className="field"><span>Notification title</span><div className="input-wrap"><Bell size={16} /><input value={pushTitle} onChange={(event) => setPushTitle(event.target.value)} maxLength={80} placeholder="e.g. Important safety update" required /></div></label>
              <label className="field"><span>Notification description</span><textarea value={pushBody} onChange={(event) => setPushBody(event.target.value)} maxLength={240} rows={4} placeholder="Write the message every member should see." required /></label>
              <div className="admin-audience"><Smartphone size={17} /><span><strong>{pushStatus.activeDevices}</strong> active installed app{pushStatus.activeDevices === 1 ? '' : 's'} will be targeted.{pushStatus.devices?.length ? <small>Registered for: {pushStatus.devices.map((device) => device.user.username).join(', ')}</small> : <small>No member currently has an active Android push token.</small>}</span></div>
              {pushError && <div className="form-error" role="alert">{pushError}</div>}
              {pushResult && <div className={`admin-broadcast-result ${pushResult.failed ? 'has-failures' : ''}`}><CheckCircle2 size={17} /><span>Firebase accepted <strong>{pushResult.sent}</strong> of {pushResult.total} device{pushResult.total === 1 ? '' : 's'}.{pushResult.failed > 0 ? ` ${pushResult.failed} failed or inactive.` : ''} Acceptance does not prove the phone displayed it.</span></div>}
              <button className="button button-primary button-full" type="submit" disabled={busyId === 'broadcast' || !pushStatus.pushConfigured || pushStatus.activeDevices === 0}>{busyId === 'broadcast' ? <LoaderCircle size={17} className="spin" /> : <Send size={17} />}{busyId === 'broadcast' ? 'Sending…' : 'Send to all installed apps'}</button>
            </form>
            <div className="push-preview-wrap"><small>Notification preview</small><div className="push-preview"><span className="push-app-icon"><img src="/assets/thrinetra-icon.png" alt="THRINETRA" /></span><div><strong>{pushTitle.trim() || 'THRINETRA update'}</strong><p>{pushBody.trim() || 'Your official notification description will appear here.'}</p><small>THRINETRA · now</small></div></div><p className="push-preview-note">The THRINETRA icon, title and description are shown on the recipient’s device. Delivery still depends on notification permission, Google Play services and OEM battery settings.</p></div>
          </div>
        </section>}

        <footer className="admin-footer"><span><CircleAlert size={14} /> PostgreSQL is the source of truth. Socket.IO updates this workspace in real time.</span><span>THRINETRA Admin · {session?.user.username}</span></footer>
      </main>

      <Modal open={officerOpen} onClose={() => setOfficerOpen(false)} title={editingOfficer ? 'Edit official contact' : 'Add official contact'} wide>
        <form className="stack-form" onSubmit={submitOfficer}>
          <div className="notice notice-gold"><ShieldCheck size={18} /><span>Only add authorized public contact information. Do not invent personal numbers or private emails.</span></div>
          <div className="form-grid-two"><label className="field"><span>Name</span><div className="input-wrap"><input value={officerForm.name} onChange={(event) => setOfficerForm({ ...officerForm, name: event.target.value })} required /></div></label><label className="field"><span>Rank / service</span><div className="input-wrap"><input value={officerForm.rank} onChange={(event) => setOfficerForm({ ...officerForm, rank: event.target.value })} required /></div></label></div>
          <label className="field"><span>Unit / department</span><div className="input-wrap"><input value={officerForm.unit} onChange={(event) => setOfficerForm({ ...officerForm, unit: event.target.value })} required /></div></label>
          <label className="field"><span>Designation / responsibility</span><div className="input-wrap"><input value={officerForm.designation} onChange={(event) => setOfficerForm({ ...officerForm, designation: event.target.value })} required /></div></label>
          <label className="field"><span>Category</span><div className="input-wrap"><select value={officerForm.category} onChange={(event) => setOfficerForm({ ...officerForm, category: event.target.value as OfficerInput['category'] })}><option value="EMERGENCY">Emergency</option><option value="WORKPLACE">Workplace</option><option value="SEXUAL_HARASSMENT">Sexual Harassment</option><option value="MISCONDUCT">Misconduct</option></select></div></label>
          <div className="form-grid-two"><label className="field"><span>Official phone</span><div className="input-wrap"><input value={officerForm.phone} onChange={(event) => setOfficerForm({ ...officerForm, phone: event.target.value })} /></div></label><label className="field"><span>Official email</span><div className="input-wrap"><input type="email" value={officerForm.email} onChange={(event) => setOfficerForm({ ...officerForm, email: event.target.value })} /></div></label></div>
          <label className="check-label"><input type="checkbox" checked={officerForm.active} onChange={(event) => setOfficerForm({ ...officerForm, active: event.target.checked })} /> Active and visible to verified members</label>
          {formError && <div className="form-error" role="alert">{formError}</div>}
          <button className="button button-primary button-full" type="submit" disabled={busyId === 'officer-form'}>{busyId === 'officer-form' ? 'Saving…' : editingOfficer ? 'Save changes' : 'Add official contact'}</button>
        </form>
      </Modal>
    </div>
  );
}
