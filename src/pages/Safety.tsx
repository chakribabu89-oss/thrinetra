import { ArrowRight, BellRing, BookOpen, CheckCircle2, ChevronRight, CircleAlert, LocateFixed, LockKeyhole, MapPin, Mic, Phone, Settings2, ShieldCheck, Siren, Smartphone, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ScreenHeader } from '../components/MobileLayout';
import { ProgressRing, StatusPill, Toggle } from '../components/UI';
import { useApp } from '../context/AppContext';
import { useNativeVoiceStatus } from '../useNativeVoiceStatus';

export function SafetyPage() {
  const { settings, contacts } = useApp();
  const nativeVoice = useNativeVoiceStatus();
  const voiceActive = nativeVoice.isNative ? nativeVoice.listening : settings.voiceTrigger;
  const checks = [voiceActive, settings.locationSharing, settings.smsFallback, contacts.length > 0, settings.nearbyVisibility];
  const score = Math.round(checks.filter(Boolean).length / checks.length * 100);

  return (
    <div className="screen">
      <ScreenHeader title="Safety centre" subtitle="Your readiness at a glance" action={<Link to="/app/settings" className="icon-button gold" aria-label="Safety settings"><Settings2 size={20} /></Link>} />
      <section className="readiness-score-card">
        <ProgressRing value={score} size={82} label={`${score}%`} />
        <div><span className="eyebrow">SAFETY READINESS</span><h2>{score >= 80 ? 'You are well prepared' : 'Complete your safety setup'}</h2><p>{score >= 80 ? 'Your key safety controls are active for this shift.' : 'Review the recommended controls below.'}</p></div>
      </section>
      <div className="section-heading compact"><div><span className="eyebrow">QUICK STATUS</span><h2>Essential protections</h2></div></div>
      <div className="protection-list">
        <Link to="/app/commands" className="protection-row"><span className={voiceActive ? 'protection-green' : 'protection-muted'}><Mic size={20} /></span><div><strong>Voice emergency trigger</strong><small>{voiceActive ? `Active · ${nativeVoice.isNative ? nativeVoice.command : 'Help Help Help'}` : nativeVoice.isNative && nativeVoice.active ? 'Preparing offline listener…' : 'Paused'}</small></div><StatusPill tone={voiceActive ? 'green' : 'muted'}>{voiceActive ? 'Active' : 'Paused'}</StatusPill><ChevronRight size={16} /></Link>
        <Link to="/app/contacts" className="protection-row"><span className={contacts.length ? 'protection-green' : 'protection-red'}><Users size={20} /></span><div><strong>Trusted contacts</strong><small>{contacts.length} of 4 people added</small></div><StatusPill tone={contacts.length ? 'green' : 'red'}>{contacts.length ? 'Ready' : 'Required'}</StatusPill><ChevronRight size={16} /></Link>
        <Link to="/app/settings" className="protection-row"><span className={settings.locationSharing ? 'protection-green' : 'protection-muted'}><LocateFixed size={20} /></span><div><strong>Location sharing</strong><small>{settings.locationSharing ? 'Opt-in sharing enabled' : 'Currently paused'}</small></div><StatusPill tone={settings.locationSharing ? 'green' : 'muted'}>{settings.locationSharing ? 'On' : 'Off'}</StatusPill><ChevronRight size={16} /></Link>
        <Link to="/app/settings" className="protection-row"><span className={settings.smsFallback ? 'protection-green' : 'protection-muted'}><Smartphone size={20} /></span><div><strong>SMS fallback</strong><small>When mobile data is unavailable</small></div><StatusPill tone={settings.smsFallback ? 'green' : 'muted'}>{settings.smsFallback ? 'On' : 'Off'}</StatusPill><ChevronRight size={16} /></Link>
      </div>
      <section className="sos-sequence-card">
        <div className="panel-heading"><div><Siren size={18} /><h2>Your SOS sequence</h2></div><StatusPill tone="red">Critical</StatusPill></div>
        <div className="sequence-list">
          <div><span>1</span><p><strong>Trigger</strong>Tap SOS or say your emergency phrase.</p></div>
          <div><span>2</span><p><strong>Locate</strong>Get the freshest available GPS position.</p></div>
          <div><span>3</span><p><strong>Alert</strong>Notify trusted contacts by available channels.</p></div>
          <div><span>4</span><p><strong>Assist</strong>Open 112 and the emergency status screen.</p></div>
        </div>
        <Link to="/app/home" className="button button-danger button-full"><Siren size={17} /> Go to SOS</Link>
      </section>
      <div className="safety-shortcuts">
        <Link to="/app/guide"><BookOpen size={21} /><strong>Emergency guide</strong><ArrowRight size={16} /></Link>
        <Link to="/app/support"><Phone size={21} /><strong>Get support</strong><ArrowRight size={16} /></Link>
      </div>
      <div className="notice notice-red"><CircleAlert size={18} /><span>No app can guarantee alert delivery without mobile data or cellular SMS. Always call 112 in immediate danger.</span></div>
    </div>
  );
}

export function SettingsPage() {
  const { settings, updateSettings, contacts } = useApp();
  const nativeVoice = useNativeVoiceStatus();
  const rows: { key: keyof typeof settings; title: string; description: string; icon: typeof Mic }[] = [
    { key: 'voiceTrigger', title: 'Voice emergency trigger', description: nativeVoice.isNative ? 'Managed by the Android offline protection service.' : 'Browser preview only; locked-screen listening requires the Android app.', icon: Mic },
    { key: 'locationSharing', title: 'Location sharing', description: 'Share location during SOS and with trusted contacts.', icon: LocateFixed },
    { key: 'backgroundLocation', title: 'Background location', description: 'Continue justified updates while the app is not open.', icon: MapPin },
    { key: 'smsFallback', title: 'SMS fallback', description: 'Use cellular SMS when internet data is unavailable.', icon: Smartphone },
    { key: 'lockScreenDetails', title: 'Lock-screen details', description: 'Show sensitive alert details on a locked screen.', icon: LockKeyhole },
    { key: 'nearbyVisibility', title: 'Nearby visibility', description: 'Appear in opted-in nearby shift searches.', icon: Users },
    { key: 'soundFeedback', title: 'Sound & vibration feedback', description: 'Confirm actions with clear sensory feedback.', icon: BellRing },
  ];

  return (
    <div className="screen">
      <ScreenHeader title="Safety settings" subtitle="You control your privacy" back />
      <div className="settings-privacy-card"><span><LockKeyhole size={25} /></span><div><strong>Consent comes first</strong><p>Turn sharing off at any time. Your location is never public to ordinary members.</p></div></div>
      <div className="section-heading compact"><div><span className="eyebrow">CONTROLS</span><h2>Safety & privacy</h2></div></div>
      <div className="settings-list">
        {rows.map(({ key, title, description, icon: Icon }) => <div className="setting-row" key={key}><span className="setting-icon"><Icon size={19} /></span><div><strong>{title}</strong><p>{description}</p></div><Toggle checked={key === 'voiceTrigger' && nativeVoice.isNative ? nativeVoice.active : settings[key]} onChange={(checked) => { if (key === 'voiceTrigger' && nativeVoice.isNative) nativeVoice.openProtection(); else updateSettings({ [key]: checked }); }} label={title} /></div>)}
      </div>
      <div className="section-heading compact"><div><span className="eyebrow">DEVICE PERMISSIONS</span><h2>Android permissions</h2></div></div>
      <div className="permission-list">
        <div><span><LocateFixed size={18} /></span><p><strong>Precise location</strong><small>Required for SOS and nearby matching</small></p><CheckCircle2 size={18} className="text-green" /></div>
        <div><span><Mic size={18} /></span><p><strong>Microphone</strong><small>Required for voice command detection</small></p><CheckCircle2 size={18} className="text-green" /></div>
        <div><span><Smartphone size={18} /></span><p><strong>SMS</strong><small>Required for offline emergency fallback</small></p><StatusPill tone="gold">Review</StatusPill></div>
        <div><span><BellRing size={18} /></span><p><strong>Notifications</strong><small>Required for calls and emergency updates</small></p><CheckCircle2 size={18} className="text-green" /></div>
      </div>
      <Link to="/app/contacts" className="settings-link-row"><span><Users size={18} /> Trusted contacts</span><strong>{contacts.length}/4</strong><ChevronRight size={16} /></Link>
      <div className="notice notice-blue"><ShieldCheck size={18} /><span>Production Android builds must request only permissions required by active features and explain why each is needed.</span></div>
    </div>
  );
}
