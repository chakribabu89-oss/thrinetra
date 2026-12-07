import { BadgeCheck, Building2, ExternalLink, Mail, Phone, Search, ShieldCheck, UserRound } from 'lucide-react';
import { useState } from 'react';
import { ScreenHeader } from '../components/MobileLayout';
import { StatusPill } from '../components/UI';
import type { Officer } from '../data';
import { useApp } from '../context/AppContext';

const categories = ['All', 'Emergency', 'Workplace', 'Sexual Harassment', 'Misconduct'] as const;

export default function Officers() {
  const { officers } = useApp();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<(typeof categories)[number]>('All');
  const [selected, setSelected] = useState<Officer | null>(null);

  const filtered = officers.filter((officer) => (category === 'All' || officer.category === category) && `${officer.name} ${officer.rank} ${officer.unit} ${officer.designation}`.toLowerCase().includes(query.toLowerCase()));

  return (
    <div className="screen">
      <ScreenHeader title="Official public contacts" subtitle="Verified helplines & CISF feedback channel" back />
      <div className="officer-intro"><span><ShieldCheck size={25} /></span><div><strong>Reach the right authority</strong><p>Only authorized public contacts are shown. Named senior women officer and Internal Committee details must come from CISF; no personal numbers or private emails have been invented.</p></div></div>
      <div className="search-field"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search helpline, unit or service" /></div>
      <div className="filter-chips scroll-chips">{categories.map((item) => <button key={item} className={category === item ? 'active' : ''} onClick={() => setCategory(item)}>{item}</button>)}</div>
      <div className="officer-list">
        {filtered.map((officer) => (
          <article className="officer-card" key={officer.id}>
            <div className="officer-card-head"><span className="officer-avatar"><UserRound size={25} /></span><div><h3>{officer.name}</h3><p>{officer.rank}</p></div><StatusPill tone="green"><BadgeCheck size={12} /> Public</StatusPill></div>
            <div className="officer-detail"><Building2 size={15} /><span>{officer.unit}</span></div>
            <div className="officer-detail"><ShieldCheck size={15} /><span>{officer.designation}</span></div>
            {officer.phone && <div className="officer-detail"><Phone size={15} /><span>{officer.phone}</span></div>}
            {officer.email && <div className="officer-detail"><Mail size={15} /><span>{officer.email}</span></div>}
            <div className="officer-category"><span>{officer.category}</span><small>{officer.verified}</small></div>
            <div className="officer-actions">
              {officer.phone && <a href={`tel:${officer.phone}`} className="button button-secondary"><Phone size={16} /> Call</a>}
              {officer.email && <a href={`mailto:${officer.email}`} className="button button-secondary"><Mail size={16} /> Email</a>}
              {officer.sourceUrl && <a className="icon-button" href={officer.sourceUrl} target="_blank" rel="noreferrer" aria-label="Open official source"><ExternalLink size={17} /></a>}
            </div>
          </article>
        ))}
        {filtered.length === 0 && <div className="empty-state"><Search size={32} /><h3>No contacts found</h3><p>Try another helpline or category.</p></div>}
      </div>
      <div className="notice notice-gold"><ShieldCheck size={18} /><span>For immediate danger, call 112. This directory does not prove that a complaint was officially received. Request named officer and Internal Committee details through the CISF HQ public feedback/PRO channel.</span></div>

      {selected && <div className="modal-backdrop" onMouseDown={() => setSelected(null)}><div className="modal-card" onMouseDown={(event) => event.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">OFFICIAL PUBLIC CONTACT</span><h2>{selected.name}</h2></div><button className="icon-button" onClick={() => setSelected(null)}>×</button></div><div className="officer-modal-body"><StatusPill tone="green"><BadgeCheck size={12} /> {selected.verified}</StatusPill><h3>{selected.rank}</h3><p>{selected.designation}</p><p>{selected.unit}</p>{selected.phone && <div className="officer-contact-line"><Phone size={16} /> {selected.phone}</div>}{selected.email && <div className="officer-contact-line"><Mail size={16} /> {selected.email}</div>}<div className="notice notice-blue">{selected.category === 'Sexual Harassment' ? 'Use the designated Internal Committee or official complaint mechanism.' : 'Use emergency services for immediate danger. Public feedback channels are not emergency dispatch.'}</div>{selected.sourceUrl && <a className="button button-primary button-full" href={selected.sourceUrl} target="_blank" rel="noreferrer"><ExternalLink size={17} /> Open official source</a>}</div></div></div>}
    </div>
  );
}
