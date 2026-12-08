import { CheckCircle2, Mic, Plus, Radio, ShieldAlert, Trash2, Volume2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ScreenHeader } from '../components/MobileLayout';
import { Modal } from '../components/UI';
import { useApp } from '../context/AppContext';
import { getNativeBridge } from '../native';

interface Command { id: string; phrase: string; enabled: boolean }

export default function Commands() {
  const [commands, setCommands] = useState<Command[]>([
    { id: 'cmd1', phrase: 'Help Help Help', enabled: true },
    { id: 'cmd2', phrase: 'Please help me', enabled: false },
  ]);
  const [open, setOpen] = useState(false);
  const [phrase, setPhrase] = useState('');
  const [testing, setTesting] = useState<string | null>(null);
  const [nativeActive, setNativeActive] = useState(false);
  const [nativeState, setNativeState] = useState('STOPPED');
  const [nativeCommand, setNativeCommand] = useState('Help Help Help');
  const { showToast, settings, updateSettings } = useApp();
  const nativeBridge = getNativeBridge();

  useEffect(() => {
    const bridge = getNativeBridge();
    if (!bridge) return;
    const sync = () => {
      const command = bridge.getEmergencyCommand();
      const active = bridge.getProtectionActive();
      const state = bridge.getEngineState();
      setNativeCommand(command);
      setNativeActive(active);
      setNativeState(state);
      setCommands((current) => {
        const existing = current.find((item) => item.phrase.toLowerCase() === command.toLowerCase());
        if (existing) return current.map((item) => ({ ...item, enabled: item.id === existing.id }));
        return [{ id: 'native-command', phrase: command, enabled: true }, ...current.map((item) => ({ ...item, enabled: false }))].slice(0, 5);
      });
    };
    sync();
    const timer = window.setInterval(sync, 1_000);
    return () => window.clearInterval(timer);
  }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const cleanPhrase = phrase.trim();
    if (!cleanPhrase) return;
    if (commands.length >= 5 && !nativeBridge) return showToast('You can save up to five emergency phrases.');
    if (nativeBridge) {
      if (!nativeBridge.setEmergencyCommand(cleanPhrase)) {
        showToast('Use an Android command between 3 and 40 characters.');
        return;
      }
      setNativeCommand(cleanPhrase);
      setCommands((current) => [
        { id: `cmd-${Date.now()}`, phrase: cleanPhrase, enabled: true },
        ...current
          .filter((item) => item.phrase.toLowerCase() !== cleanPhrase.toLowerCase())
          .map((item) => ({ ...item, enabled: false })),
      ].slice(0, 5));
      showToast('Emergency phrase saved to the Android offline listener.');
    } else {
      setCommands((current) => [...current, { id: `cmd-${Date.now()}`, phrase: cleanPhrase, enabled: true }]);
      showToast('Emergency phrase saved in this browser preview.');
    }
    setPhrase('');
    setOpen(false);
  };

  const test = (item: Command) => {
    setTesting(item.id);
    showToast(`Testing “${item.phrase}”. This preview will not trigger a real SOS.`);
    window.setTimeout(() => setTesting(null), 2_500);
  };

  const remove = (command: Command) => {
    if (nativeBridge && command.phrase.toLowerCase() === nativeCommand.toLowerCase()) {
      showToast('Save a new phrase to replace the active Android command.');
      return;
    }
    setCommands((current) => current.filter((item) => item.id !== command.id));
  };

  const nativeListening = nativeActive && nativeState === 'LISTENING';
  const engineActive = nativeBridge ? nativeListening : settings.voiceTrigger;
  const engineTitle = nativeBridge
    ? !nativeActive ? 'Android protection paused' : nativeListening ? 'Offline listener ready' : nativeState === 'RETRYING' ? 'Microphone busy · retrying' : 'Preparing Android listener…'
    : settings.voiceTrigger ? 'Browser preview enabled' : 'Voice trigger paused';
  const engineText = nativeBridge
    ? 'The bundled Vosk engine listens continuously on this phone, works offline, and does not save or upload audio.'
    : 'This browser preview cannot listen while the phone is locked. Open the Android app and enable native protection.';

  return (
    <div className="screen">
      <ScreenHeader title="Voice commands" subtitle="Help that understands your voice" back action={<button className="icon-button gold" onClick={() => setOpen(true)} aria-label="Add command"><Plus size={20} /></button>} />
      <div className={`voice-engine-card ${engineActive ? 'engine-active' : ''}`}>
        <div className="voice-engine-visual"><span /><span /><span /><Mic size={30} /></div>
        <div><span className="eyebrow">COMMAND ENGINE</span><h2>{engineTitle}</h2><p>{engineText}</p></div>
        {nativeBridge ? (
          <button className="button button-primary button-full" onClick={() => nativeBridge.openProtection()}>Open Android protection</button>
        ) : (
          <button className={`button ${settings.voiceTrigger ? 'button-secondary' : 'button-primary'} button-full`} onClick={() => updateSettings({ voiceTrigger: !settings.voiceTrigger })}>{settings.voiceTrigger ? 'Pause browser preview' : 'Enable browser preview'}</button>
        )}
      </div>
      <div className="section-heading compact"><div><span className="eyebrow">SAVED PHRASES</span><h2>Emergency commands</h2></div><span className="count-badge">{commands.length}/5</span></div>
      <div className="command-list">
        {commands.map((command) => (
          <article className={`command-card ${command.enabled ? 'enabled' : ''}`} key={command.id}>
            <span className="command-icon">{command.id === 'cmd1' ? <ShieldAlert size={22} /> : <Mic size={22} />}</span>
            <div><strong>“{command.phrase}”</strong><small>{command.enabled ? nativeBridge ? 'Active Android emergency phrase' : 'Active emergency phrase' : 'Saved but paused'}</small></div>
            <div className="command-actions">
              <button onClick={() => test(command)} aria-label={`Test ${command.phrase}`} className={testing === command.id ? 'testing' : ''}>{testing === command.id ? <Radio size={17} /> : <Volume2 size={17} />}</button>
              <button onClick={() => remove(command)} aria-label={`Delete ${command.phrase}`}><Trash2 size={17} /></button>
            </div>
          </article>
        ))}
      </div>
      <div className="notice notice-gold"><CheckCircle2 size={18} /><span>{nativeBridge ? 'Say the active phrase clearly, even while shouting. The phone must be unlocked once after reboot on some Android 15+ devices, and manufacturer battery restrictions must be disabled.' : 'Use a phrase you can say clearly under stress. Avoid short phrases that may occur in normal conversation. Locked-screen detection requires the native Android app.'}</span></div>
      <Modal open={open} onClose={() => setOpen(false)} title="Add emergency phrase">
        <form className="stack-form" onSubmit={submit}>
          <label className="field"><span>Command phrase</span><div className="input-wrap"><Mic size={18} /><input value={phrase} onChange={(event) => setPhrase(event.target.value)} placeholder="e.g. Help Help Help" maxLength={40} autoFocus /></div></label>
          <p className="form-help">The phrase should be 2–5 words, easy to shout, and distinct from everyday speech.{nativeBridge ? ' Saving replaces the active Android command.' : ''}</p>
          <button className="button button-primary button-full" type="submit"><Plus size={17} /> Save phrase</button>
        </form>
      </Modal>
    </div>
  );
}
