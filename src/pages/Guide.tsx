import { BookOpen, CheckCircle2, ChevronDown, ChevronUp, HeartHandshake, LifeBuoy, Phone, Search, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ScreenHeader } from '../components/MobileLayout';
import { guideItems } from '../data';

export function GuidePage() {
  const [open, setOpen] = useState<string | null>('g1');
  const [query, setQuery] = useState('');
  const filtered = guideItems.filter((item) => `${item.title} ${item.summary} ${item.steps.join(' ')}`.toLowerCase().includes(query.toLowerCase()));

  return (
    <div className="screen">
      <ScreenHeader title="Emergency guide" subtitle="Calm, practical steps when it matters" />
      <div className="guide-hero"><span><BookOpen size={29} /></span><div><span className="eyebrow">ALWAYS AVAILABLE</span><h2>Know what to do next.</h2><p>Essential guidance works offline once installed.</p></div></div>
      <div className="search-field"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search safety guidance" /></div>
      <div className="guide-list">
        {filtered.map((item, index) => {
          const expanded = open === item.id;
          return <article className={`guide-card ${expanded ? 'expanded' : ''}`} key={item.id}><button className="guide-card-head" onClick={() => setOpen(expanded ? null : item.id)}><span>{String(index + 1).padStart(2, '0')}</span><div><strong>{item.title}</strong><small>{item.summary}</small></div>{expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}</button>{expanded && <div className="guide-steps">{item.steps.map((step, stepIndex) => <p key={step}><CheckCircle2 size={16} /><span><strong>{stepIndex + 1}.</strong> {step}</span></p>)}</div>}</article>;
        })}
        {filtered.length === 0 && <div className="empty-state"><Search size={32} /><h3>No guidance found</h3><p>Try searching for SOS, metro, reporting or privacy.</p></div>}
      </div>
      <Link to="/app/support" className="support-card"><span><LifeBuoy size={24} /></span><div><strong>Need help using THRINETRA?</strong><p>Visit support or contact the safety team.</p></div><ChevronDown size={18} className="rotate-90" /></Link>
      <div className="notice notice-red"><Phone size={18} /><span>Immediate danger in India? Call <a href="tel:112"><strong>112</strong></a>. Do not wait for an in-app response.</span></div>
    </div>
  );
}

const faqs = [
  { q: 'Is my location always shared?', a: 'No. Location sharing is opt-in. You can pause nearby visibility or stop sharing from Safety Settings at any time.' },
  { q: 'What happens without internet?', a: 'The native Android app can use GPS and cellular SMS where available, then queue backend updates. Delivery cannot be guaranteed if neither data nor SMS is available.' },
  { q: 'Who can see my Red Flag report?', a: 'Eligible verified members can see the report immediately, but ordinary members cannot see who submitted it. Protected audit records are available only to authorized reviewers.' },
  { q: 'Does six votes prove misconduct?', a: 'No. Six verified votes trigger authorized review of a pattern of concerns. They are not a finding of guilt.' },
  { q: 'Can I install this preview?', a: 'Yes. Download app offers the Kotlin Android 0.2.19 test APK and the Add to Home Screen PWA option. The APK opens the complete THRINETRA screens and includes native SOS after sign-in, one-toggle permission setup, push readiness status, synced trusted contacts, persistent login and a continuous offline Vosk voice listener. It has not yet passed physical-device testing and must not be treated as a production safety service.' },
];

export function SupportPage() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="screen">
      <ScreenHeader title="24×7 support" subtitle="Help for the safety network" back />
      <div className="support-hero"><span><HeartHandshake size={34} /></span><h2>You are not alone.</h2><p>For immediate danger, call 112. For app support, use the channels below.</p><a href="tel:112" className="button button-danger"><Phone size={17} /> Call emergency · 112</a></div>
      <div className="support-channels"><a href="mailto:support@thrinetra.example"><span>✉️</span><div><strong>Email support</strong><small>Response target: within 24 hours</small></div></a><a href="tel:18001234567"><span>☎️</span><div><strong>Helpline</strong><small>Demo number · replace before launch</small></div></a></div>
      <div className="section-heading compact"><div><span className="eyebrow">COMMON QUESTIONS</span><h2>Support centre</h2></div></div>
      <div className="faq-list">{faqs.map((faq, index) => <article className={`faq-card ${open === index ? 'expanded' : ''}`} key={faq.q}><button onClick={() => setOpen(open === index ? null : index)}><strong>{faq.q}</strong>{open === index ? <ChevronUp size={17} /> : <ChevronDown size={17} />}</button>{open === index && <p>{faq.a}</p>}</article>)}</div>
      <div className="notice notice-gold"><ShieldCheck size={18} /><span>This is a demonstration. Support contacts are placeholders and must be replaced with authorized official channels before deployment.</span></div>
    </div>
  );
}
