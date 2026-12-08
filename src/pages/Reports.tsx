import { AlertOctagon, AlertTriangle, CheckCircle2, ChevronDown, Flag, MessageCircle, Plus, Search, ShieldAlert, ThumbsUp, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ScreenHeader } from '../components/MobileLayout';
import { Modal, StatusPill } from '../components/UI';
import { useApp } from '../context/AppContext';
import { metroLines, type SafetyReport } from '../data';

export default function Reports() {
  const { reports, addReport, voteReport, addComment, flagReport, refreshReports } = useApp();
  const [filter, setFilter] = useState<'All' | 'Escalated' | 'Recent'>('All');
  const [query, setQuery] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [selected, setSelected] = useState<SafetyReport | null>(null);
  const [comment, setComment] = useState('');
  const [person, setPerson] = useState('');
  const [role, setRole] = useState('');
  const [line, setLine] = useState<string>('Blue Line');
  const [reason, setReason] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const syncReports = () => { void refreshReports().catch(() => undefined); };
    syncReports();
    window.addEventListener('focus', syncReports);
    return () => window.removeEventListener('focus', syncReports);
  }, [refreshReports]);

  const filtered = useMemo(() => reports.filter((report) => {
    const matchesFilter = filter === 'All' || (filter === 'Escalated' ? report.escalated : report.time.includes('Just') || report.time.includes('h'));
    const text = `${report.person} ${report.role} ${report.line} ${report.reason}`.toLowerCase();
    return matchesFilter && text.includes(query.toLowerCase());
  }), [reports, filter, query]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!person.trim() || reason.trim().length < 20) return setError('Add the person’s name and at least 20 characters of factual detail.');
    if (!accepted) return setError('Confirm that this report contains no private contact details or threats.');
    setError('');
    const published = await addReport({ person: person.trim(), role: role.trim() || 'Not specified', line, reason: reason.trim() });
    if (!published) return;
    setAddOpen(false); setPerson(''); setRole(''); setReason(''); setAccepted(false); setError('');
  };

  const selectedLive = selected ? reports.find((report) => report.id === selected.id) ?? selected : null;

  return (
    <div className="screen reports-screen">
      <ScreenHeader title="Red Flag Board" subtitle="Anonymous concerns · Verified pattern detection" back action={<button className="icon-button gold" onClick={() => setAddOpen(true)} aria-label="Add report"><Plus size={20} /></button>} />
      <div className="report-safety-note"><ShieldAlert size={21} /><div><strong>Speak up. Stay anonymous.</strong><p>Reports publish immediately. They are allegations, not findings of guilt.</p></div></div>
      <div className="search-field"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search person, line or concern" /></div>
      <div className="filter-chips">{['All', 'Escalated', 'Recent'].map((item) => <button key={item} className={filter === item ? 'active' : ''} onClick={() => setFilter(item as typeof filter)}>{item}{item === 'Escalated' && <span>{reports.filter((report) => report.escalated).length}</span>}</button>)}</div>
      <div className="report-list">
        {filtered.map((report) => (
          <article className={`report-card ${report.escalated ? 'escalated' : ''}`} key={report.id}>
            <div className="report-card-top"><div className="report-avatar"><AlertTriangle size={22} /></div><div className="report-title"><div><h3>{report.person}</h3>{report.escalated && <StatusPill tone="red">Escalated</StatusPill>}</div><p>{report.role} · {report.line}</p></div><span className="report-time">{report.time}</span></div>
            <p className="report-reason">{report.reason}</p>
            <div className="report-card-actions"><button className={report.voted ? 'voted' : ''} onClick={() => voteReport(report.id)} disabled={report.voted}><ThumbsUp size={16} /> {report.votes} {report.voted ? 'Supported' : 'votes'}</button><button onClick={() => { setSelected(report); setComment(''); }}><MessageCircle size={16} /> {report.comments.length}</button><button onClick={() => flagReport(report.id)} disabled={report.flagged}><Flag size={15} /> {report.flagged ? 'Flagged' : 'Flag'}</button></div>
            <div className="vote-progress"><span style={{ width: `${Math.min(report.votes / 6 * 100, 100)}%` }} /></div>
            <div className="vote-caption"><span>{report.escalated ? <><CheckCircle2 size={12} /> Sent for authorized review</> : `${Math.max(6 - report.votes, 0)} more votes to trigger review`}</span><span>Unverified allegation</span></div>
          </article>
        ))}
        {filtered.length === 0 && <div className="empty-state"><Search size={32} /><h3>No matching reports</h3><p>Try a different search or filter.</p></div>}
      </div>
      <button className="button button-primary button-full" onClick={() => setAddOpen(true)}><Plus size={18} /> Add anonymous report</button>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add anonymous report" wide>
        <form className="stack-form" onSubmit={submit}>
          <div className="notice notice-gold"><AlertOctagon size={18} /><span>Publish factual concerns only. Do not include phone numbers, addresses, threats or abusive content.</span></div>
          <div className="form-grid-two"><label className="field"><span>Person’s name</span><div className="input-wrap"><input value={person} onChange={(event) => setPerson(event.target.value)} placeholder="Name or description" /></div></label><label className="field"><span>Role / department <em>optional</em></span><div className="input-wrap"><input value={role} onChange={(event) => setRole(event.target.value)} placeholder="e.g. Faculty · CSE" /></div></label></div>
          <label className="field"><span>Delhi Metro line</span><div className="input-wrap"><select value={line} onChange={(event) => setLine(event.target.value)}>{metroLines.map((item) => <option key={item}>{item}</option>)}</select></div></label>
          <label className="field"><span>What happened?</span><textarea value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Describe the behaviour factually. Do not include private contact details." rows={4} maxLength={600} /><small className="field-hint">{reason.length}/600 characters</small></label>
          <label className="check-label terms-check"><input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} /><span>I confirm this is a factual concern and contains no private contact information.</span></label>
          {error && <div className="form-error">{error}</div>}
          <button className="button button-primary button-full" type="submit"><Flag size={17} /> Publish anonymously</button>
        </form>
      </Modal>

      <Modal open={!!selectedLive} onClose={() => setSelected(null)} title="Report details" wide>
        {selectedLive && <>
          <div className="detail-report-head"><div className="report-avatar"><AlertTriangle size={24} /></div><div><h3>{selectedLive.person}</h3><p>{selectedLive.role} · {selectedLive.line}</p></div>{selectedLive.escalated && <StatusPill tone="red">Escalated</StatusPill>}</div>
          <p className="detail-reason">{selectedLive.reason}</p>
          <button className={`button ${selectedLive.voted ? 'button-secondary' : 'button-primary'} button-full`} onClick={() => voteReport(selectedLive.id)} disabled={selectedLive.voted}><ThumbsUp size={17} /> {selectedLive.voted ? 'You supported this report' : `Support this report · ${selectedLive.votes} votes`}</button>
          <div className="comments-heading"><MessageCircle size={17} /><h3>Anonymous discussion</h3><span>{selectedLive.comments.length}</span></div>
          <div className="comment-list">{selectedLive.comments.map((item) => <div className="comment" key={item.id}><span className="avatar avatar-small">{item.author[0]}</span><div><strong>{item.author}</strong><p>{item.text}</p><small>{item.time}</small></div></div>)}</div>
          <form className="comment-form" onSubmit={(event) => { event.preventDefault(); addComment(selectedLive.id, comment); setComment(''); }}><input value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Share a relevant experience…" maxLength={300} /><button className="button button-primary" type="submit">Post</button></form>
          <p className="micro-disclaimer">Six or more verified votes trigger an escalation workflow. They do not establish guilt.</p>
        </>}
      </Modal>
    </div>
  );
}
