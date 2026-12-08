import { Bell, BookOpen, CheckCircle2, ChevronRight, CircleHelp, Copy, FileText, History, KeyRound, LogOut, MapPin, Settings2, ShieldCheck, Smartphone, UserRound, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DownloadButton } from '../components/DownloadButton';
import { ScreenHeader } from '../components/MobileLayout';
import { StatusPill } from '../components/UI';
import { useApp } from '../context/AppContext';
import type { Shift } from '../data';

export default function Profile() {
  const { user, updateUser, activationKey, generateActivationKey, logout, showToast } = useApp();
  const [seconds, setSeconds] = useState(30);
  const [savingShift, setSavingShift] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!activationKey) return;
    setSeconds(30);
    const interval = window.setInterval(() => setSeconds((current) => current <= 1 ? 0 : current - 1), 1000);
    return () => window.clearInterval(interval);
  }, [activationKey]);

  const copyKey = async () => {
    if (!activationKey || seconds === 0) return;
    try { await navigator.clipboard.writeText(activationKey); showToast('Activation key copied. Share it privately.'); }
    catch { showToast('Copy this key privately before it expires.'); }
  };

  const changeShift = async (shift: Shift) => {
    if (savingShift || shift === user.shift) return;
    setSavingShift(true);
    try {
      await updateUser({ shift });
      showToast(`Shift updated to ${shift}. Nearby matching now uses this shift.`);
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'Could not update your shift. Please retry.');
    } finally {
      setSavingShift(false);
    }
  };

  return (
    <div className="screen profile-screen">
      <ScreenHeader title="My profile" subtitle="Account, shift and invitations" back action={<Link to="/app/settings" className="icon-button gold" aria-label="Settings"><Settings2 size={20} /></Link>} />
      <section className="profile-card">
        <span className="avatar profile-avatar">{user.username.split(' ').map((part) => part[0]).slice(0, 2).join('')}<i><CheckCircle2 size={11} /></i></span>
        <h2>{user.username}</h2><p>{user.line} · CISF women personnel</p>
        <div><StatusPill tone={user.status === 'Verified' ? 'green' : 'gold'}><ShieldCheck size={12} /> {user.status}</StatusPill><StatusPill tone="blue">{user.shift}</StatusPill></div>
        <small>Member since {user.joined}</small>
      </section>
      <section className="panel profile-info-panel">
        <div><MapPin size={17} /><span>Assigned metro line</span><strong>{user.line}</strong></div>
        <div><Users size={17} /><span>Invited by</span><strong>{user.invitedBy ?? 'Not recorded'}</strong></div>
        <div><ShieldCheck size={17} /><span>Account status</span><strong>{user.status}</strong></div>
      </section>
      <section className="panel shift-panel"><div className="panel-heading"><div><UserRound size={17} /><h2>My shift</h2></div><StatusPill tone="gold">{savingShift ? 'Saving…' : 'Configurable'}</StatusPill></div><p>Select your current shift for nearby safety matching. This is saved to your account and used by the server.</p><div className="shift-options">{(['A Shift', 'B Shift', 'C Shift'] as Shift[]).map((shift) => <button key={shift} className={user.shift === shift ? 'active' : ''} disabled={savingShift} onClick={() => void changeShift(shift)}>{shift}</button>)}</div></section>
      <section className="panel activation-panel">
        <div className="panel-heading"><div><KeyRound size={18} /><h2>Invite a sister</h2></div><StatusPill tone="gold">30 sec key</StatusPill></div>
        <p>Generate a single-use activation key for a verified colleague. The key expires after 30 seconds.</p>
        {activationKey ? <div className={`activation-key ${seconds === 0 ? 'expired' : ''}`}><div><strong>{activationKey}</strong><span>{seconds > 0 ? `Expires in ${seconds}s` : 'Key expired'}</span></div><button onClick={copyKey} disabled={seconds === 0} aria-label="Copy activation key"><Copy size={18} /></button></div> : <button className="button button-primary button-full" onClick={() => void generateActivationKey()}><KeyRound size={17} /> Generate activation key</button>}
        {activationKey && seconds === 0 && <button className="button button-secondary button-full" onClick={() => void generateActivationKey()}>Generate a new key</button>}
        <small className="micro-disclaimer">An activation key proves invitation. Member access activates immediately after registration.</small>
      </section>
      <div className="profile-links"><Link to="/app/settings"><Settings2 size={18} /> Safety settings <ChevronRight size={16} /></Link><Link to="/privacy"><ShieldCheck size={18} /> Privacy policy <ChevronRight size={16} /></Link><Link to="/terms"><FileText size={18} /> Terms of use <ChevronRight size={16} /></Link></div>
      <button className="button button-danger-ghost button-full" onClick={() => { logout(); navigate('/login'); }}><LogOut size={17} /> Sign out</button>
    </div>
  );
}

export function MorePage() {
  const { user } = useApp();
  const groups = [
    { title: 'Network', items: [
      { to: '/app/reports', label: 'Red Flag Board', description: 'Anonymous concerns & pattern detection', icon: ShieldCheck },
      { to: '/app/officers', label: 'Senior women officers', description: 'Official complaint directory', icon: Users },
      { to: '/app/nearby', label: 'Nearby sisters', description: 'Opt-in shift safety network', icon: MapPin },
      { to: '/app/calls', label: 'Call history', description: 'Answered, missed & rejected calls', icon: History },
    ] },
    { title: 'App', items: [
      { to: '/app/settings', label: 'Safety settings', description: 'Permissions, privacy & controls', icon: Settings2 },
      { to: '/app/support', label: 'Help & support', description: 'FAQs and contact channels', icon: CircleHelp },
    ] },
  ];
  return (
    <div className="screen more-screen">
      <ScreenHeader title="More" subtitle="Everything in your safety network" />
      <Link to="/app/profile" className="more-profile"><span className="avatar avatar-gold">{user.username.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span><div><strong>{user.username}</strong><small>{user.line} · {user.status}</small></div><ChevronRight size={18} /></Link>
      {groups.map((group) => <section className="more-group" key={group.title}><span className="eyebrow">{group.title}</span>{group.items.map(({ to, label, description, icon: Icon }) => <Link to={to} className="more-link" key={to}><span><Icon size={19} /></span><div><strong>{label}</strong><small>{description}</small></div><ChevronRight size={16} /></Link>)}</section>)}
      <div className="install-card"><span><Smartphone size={27} /></span><div><strong>Install THRINETRA</strong><p>Keep your safety network one tap away.</p></div><DownloadButton label="Install" className="button-small" /></div>
      <div className="more-legal"><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link><Link to="/guide">Safety principles</Link><span>v1.0.0 preview</span></div>
    </div>
  );
}
