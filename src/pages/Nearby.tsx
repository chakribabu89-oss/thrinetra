import { ArrowUpRight, CheckCircle2, ChevronRight, LocateFixed, MapPin, Navigation, Phone, PhoneOff, Radar, ShieldCheck, Users, Volume2, X } from 'lucide-react';
import { useState } from 'react';
import { ScreenHeader } from '../components/MobileLayout';
import { Modal, StatusPill, Toggle } from '../components/UI';
import { useApp } from '../context/AppContext';
import { nearbyMembers, type NearbyMember } from '../data';

export default function Nearby() {
  const { settings, updateSettings, showToast, user } = useApp();
  const [radius, setRadius] = useState(1);
  const [selected, setSelected] = useState<NearbyMember | null>(null);
  const [callState, setCallState] = useState<'idle' | 'calling' | 'connected'>('idle');

  const visible = nearbyMembers.filter((member) => member.available && member.shift === user.shift && parseFloat(member.distance) <= radius * 1000);

  const openCall = (member: NearbyMember) => {
    setSelected(member);
    setCallState('calling');
    window.setTimeout(() => setCallState('connected'), 2200);
  };

  const closeCall = () => { setSelected(null); setCallState('idle'); };

  return (
    <div className="screen nearby-screen">
      <ScreenHeader title="Nearby sisters" subtitle={`${user.shift} · ${user.line}`} back action={<span className="header-live"><i /> LIVE</span>} />
      <section className="availability-card">
        <div className="availability-top"><span className="availability-icon"><Radar size={23} /></span><div><strong>Shift availability</strong><p>{settings.nearbyVisibility ? 'You are discoverable to verified colleagues' : 'You are hidden from nearby searches'}</p></div><Toggle checked={settings.nearbyVisibility} onChange={(checked) => updateSettings({ nearbyVisibility: checked, locationSharing: checked })} label="Toggle nearby availability" /></div>
        <div className="radius-row"><span>Search radius</span><div>{[1, 2, 5].map((value) => <button key={value} className={radius === value ? 'active' : ''} onClick={() => setRadius(value)}>{value} km</button>)}</div></div>
      </section>

      <section className="nearby-map">
        <div className="map-grid" />
        <div className="map-road road-one" /><div className="map-road road-two" /><div className="map-road road-three" />
        <div className="map-station"><MapPin size={14} /> Rajiv Chowk</div>
        <div className="map-you"><span /><small>You</small></div>
        {visible.slice(0, 3).map((member, index) => <button key={member.id} className={`map-person map-person-${index + 1}`} onClick={() => openCall(member)} style={{ '--avatar-color': member.color } as React.CSSProperties} aria-label={`Call ${member.name}`}>{member.initials}</button>)}
        <div className="map-radius"><i /> {radius} km radius</div>
        <div className="map-controls"><button aria-label="Recenter"><LocateFixed size={18} /></button><button aria-label="Open navigation"><Navigation size={18} /></button></div>
      </section>

      <div className="section-heading compact"><div><span className="eyebrow">NEAREST FIRST</span><h2>{visible.length} colleagues nearby</h2></div><StatusPill tone="green"><ShieldCheck size={12} /> Verified</StatusPill></div>
      <div className="nearby-list">
        {visible.map((member) => (
          <article className="nearby-card" key={member.id}>
            <span className="avatar nearby-avatar" style={{ background: `${member.color}22`, color: member.color }}>{member.initials}<i><CheckCircle2 size={9} /></i></span>
            <div className="nearby-info"><div><strong>{member.name}</strong><span>{member.distance}</span></div><p>{member.line} · {member.station}</p><small><i /> Available on {member.shift}</small></div>
            <div className="nearby-actions"><button className="call-button" onClick={() => openCall(member)} aria-label={`Call ${member.name}`}><Phone size={17} /></button><button onClick={() => showToast(`Navigation to ${member.station} opened in demo.`)} aria-label={`Navigate to ${member.name}`}><ArrowUpRight size={18} /></button></div>
          </article>
        ))}
        {visible.length === 0 && <div className="empty-state"><Users size={34} /><h3>No one nearby right now</h3><p>Try a larger radius or check back after a shift change.</p></div>}
      </div>
      <div className="notice notice-blue"><ShieldCheck size={18} /><span>Only opted-in, verified members appear here. Precise locations are never shown to ordinary members.</span></div>

      <Modal open={!!selected} onClose={closeCall} title="Internet audio call">
        {selected && (
          <div className="call-screen">
            <span className="avatar call-avatar" style={{ background: `${selected.color}22`, color: selected.color }}>{selected.initials}</span>
            <h3>{selected.name}</h3><p>{selected.line} · {selected.station}</p>
            <StatusPill tone={callState === 'connected' ? 'green' : 'gold'}>{callState === 'connected' ? 'Connected · WebRTC demo' : 'Connecting securely…'}</StatusPill>
            <div className={`call-wave ${callState === 'connected' ? 'active' : ''}`}>{Array.from({ length: 15 }).map((_, index) => <i key={index} style={{ animationDelay: `${index * 0.07}s` }} />)}</div>
            <div className="call-controls"><button aria-label="Mute"><Volume2 size={20} /></button><button className="end-call" onClick={closeCall} aria-label="End call"><PhoneOff size={22} /></button><button aria-label="Close" onClick={closeCall}><X size={20} /></button></div>
            <p className="micro-disclaimer">Demo call only. Production calling requires WebRTC signalling and STUN/TURN infrastructure.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
