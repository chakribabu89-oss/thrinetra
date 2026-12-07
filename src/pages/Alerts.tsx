import { Bell, BellRing, BookOpen, CheckCheck, Flag, PhoneMissed, Radio, ShieldCheck, Users } from 'lucide-react';
import { useState } from 'react';
import { ScreenHeader } from '../components/MobileLayout';
import { useApp } from '../context/AppContext';
import type { AppAlert } from '../data';

const icons = { sos: BellRing, report: Flag, call: PhoneMissed, system: ShieldCheck, shift: Users };

export default function Alerts() {
  const { alerts, markAlertsRead, unreadAlerts } = useApp();
  const [filter, setFilter] = useState<'All' | 'Unread'>('All');
  const filtered = filter === 'All' ? alerts : alerts.filter((alert) => !alert.read);

  return (
    <div className="screen">
      <ScreenHeader title="Alerts" subtitle={`${unreadAlerts} unread update${unreadAlerts === 1 ? '' : 's'}`} action={<button className="icon-button gold" onClick={markAlertsRead} aria-label="Mark all as read"><CheckCheck size={20} /></button>} />
      <div className="filter-chips">{['All', 'Unread'].map((item) => <button key={item} className={filter === item ? 'active' : ''} onClick={() => setFilter(item as typeof filter)}>{item}{item === 'Unread' && <span>{unreadAlerts}</span>}</button>)}</div>
      <div className="alert-list">
        {filtered.map((alert: AppAlert) => {
          const Icon = icons[alert.type];
          return <article className={`alert-card ${alert.read ? '' : 'unread'}`} key={alert.id}><span className={`alert-icon alert-${alert.type}`}><Icon size={20} /></span><div><div><strong>{alert.title}</strong>{!alert.read && <i />}</div><p>{alert.message}</p><small>{alert.time}</small></div></article>;
        })}
        {filtered.length === 0 && <div className="empty-state"><Bell size={34} /><h3>You are all caught up</h3><p>Important safety updates will appear here.</p></div>}
      </div>
      <div className="notice notice-blue"><ShieldCheck size={18} /><span>Sensitive report details and precise locations are hidden from locked-screen notifications unless you explicitly enable them.</span></div>
    </div>
  );
}
