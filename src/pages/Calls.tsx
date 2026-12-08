import { PhoneIncoming, PhoneMissed, PhoneOutgoing, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ScreenHeader } from '../components/MobileLayout';
import { StatusPill } from '../components/UI';
import { useApp } from '../context/AppContext';
import { api, type ApiCallHistory } from '../lib/api';
import { getStoredAccessToken } from '../lib/session';

function formatTime(value: string) {
  return new Date(value).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDuration(seconds: number) {
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

function statusLabel(call: ApiCallHistory) {
  if (call.status === 'MISSED') return 'Missed';
  if (call.status === 'DECLINED') return 'Declined';
  if (call.status === 'CANCELLED') return 'Cancelled';
  if (call.status === 'FAILED') return 'Failed';
  if (call.status === 'ANSWERED') return 'Answered';
  return call.durationSeconds > 0 ? `Ended · ${formatDuration(call.durationSeconds)}` : 'Ended';
}

export default function Calls() {
  const { liveMode, showToast } = useApp();
  const [calls, setCalls] = useState<ApiCallHistory[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const token = getStoredAccessToken();
    if (!liveMode || !token) {
      setCalls([]);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await api.callHistory(token);
      setCalls(result.calls);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load call history.');
    } finally {
      setLoading(false);
    }
  }, [liveMode]);

  useEffect(() => { void load(); }, [load]);

  return (
    <div className="screen calls-screen">
      <ScreenHeader
        title="Call history"
        subtitle="Nearby shift calls and missed alerts"
        back
        action={<button className="icon-button gold" onClick={() => void load()} aria-label="Refresh call history" disabled={loading}><RefreshCw size={19} /></button>}
      />
      {!liveMode ? (
        <div className="empty-state"><PhoneMissed size={32} /><h3>Sign in to see calls</h3><p>Call history is private to your verified member account.</p></div>
      ) : error ? (
        <div className="empty-state"><PhoneMissed size={32} /><h3>Could not load calls</h3><p>{error}</p><button className="button button-primary" onClick={() => void load()}>Try again</button></div>
      ) : loading && calls.length === 0 ? (
        <div className="empty-state"><RefreshCw size={28} /><h3>Loading call history…</h3></div>
      ) : calls.length === 0 ? (
        <div className="empty-state"><PhoneIncoming size={32} /><h3>No calls yet</h3><p>Answered, missed, rejected and failed nearby calls will appear here.</p></div>
      ) : (
        <div className="call-history-list">
          {calls.map((call) => {
            const missed = call.status === 'MISSED';
            const Icon = missed ? PhoneMissed : call.direction === 'incoming' ? PhoneIncoming : PhoneOutgoing;
            return (
              <article className={`call-history-card ${missed ? 'missed' : ''}`} key={call.id}>
                <span className="call-history-icon"><Icon size={19} /></span>
                <div className="call-history-main">
                  <div><strong>{call.peerName}</strong><StatusPill tone={missed ? 'red' : call.status === 'FAILED' ? 'red' : call.direction === 'incoming' ? 'blue' : 'gold'}>{statusLabel(call)}</StatusPill></div>
                  <small>{call.direction === 'incoming' ? 'Incoming' : 'Outgoing'} · {formatTime(call.startedAt)}</small>
                </div>
              </article>
            );
          })}
        </div>
      )}
      <p className="micro-disclaimer">Missed calls are recorded when a nearby call is not answered before it times out.</p>
      {error && calls.length > 0 && <button className="button button-secondary button-full" onClick={() => { showToast(error); void load(); }}>Retry</button>}
    </div>
  );
}
