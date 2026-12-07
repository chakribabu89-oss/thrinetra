import { CheckCircle2, Mic, Plus, Radio, ShieldAlert, Trash2, Volume2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ScreenHeader } from '../components/MobileLayout';
import { Modal } from '../components/UI';
import { useApp } from '../context/AppContext';

interface Command { id: string; phrase: string; enabled: boolean }

export default function Commands() {
  const [commands, setCommands] = useState<Command[]>([
    { id: 'cmd1', phrase: 'Help Help Help', enabled: true },
    { id: 'cmd2', phrase: 'Please help me', enabled: false },
  ]);
  const [open, setOpen] = useState(false);
  const [phrase, setPhrase] = useState('');
  const [testing, setTesting] = useState<string | null>(null);
  const { showToast, settings, updateSettings } = useApp();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (commands.length >= 5) return showToast('You can save up to five emergency phrases.');
    if (!phrase.trim()) return;
    setCommands((current) => [...current, { id: `cmd-${Date.now()}`, phrase: phrase.trim(), enabled: true }]);
    setPhrase(''); setOpen(false);
    showToast('Emergency phrase saved.');
  };

  const test = (item: Command) => {
    setTesting(item.id);
    showToast(`Testing “${item.phrase}”. This preview will not trigger a real SOS.`);
    window.setTimeout(() => setTesting(null), 2500);
  };

  return (
    <div className="screen">
      <ScreenHeader title="Voice commands" subtitle="Help that understands your voice" back action={<button className="icon-button gold" onClick={() => setOpen(true)} aria-label="Add command"><Plus size={20} /></button>} />
      <div className={`voice-engine-card ${settings.voiceTrigger ? 'engine-active' : ''}`}>
        <div className="voice-engine-visual"><span /><span /><span /><Mic size={30} /></div>
        <div><span className="eyebrow">COMMAND ENGINE</span><h2>{settings.voiceTrigger ? 'Listening when permitted' : 'Voice trigger paused'}</h2><p>Voice detection is separate from the emergency command engine for reliability.</p></div>
        <button className={`button ${settings.voiceTrigger ? 'button-secondary' : 'button-primary'} button-full`} onClick={() => updateSettings({ voiceTrigger: !settings.voiceTrigger })}>{settings.voiceTrigger ? 'Pause voice trigger' : 'Enable voice trigger'}</button>
      </div>
      <div className="section-heading compact"><div><span className="eyebrow">SAVED PHRASES</span><h2>Emergency commands</h2></div><span className="count-badge">{commands.length}/5</span></div>
      <div className="command-list">
        {commands.map((command) => (
          <article className={`command-card ${command.enabled ? 'enabled' : ''}`} key={command.id}>
            <span className="command-icon">{command.id === 'cmd1' ? <ShieldAlert size={22} /> : <Mic size={22} />}</span>
            <div><strong>“{command.phrase}”</strong><small>{command.enabled ? 'Active emergency phrase' : 'Saved but paused'}</small></div>
            <div className="command-actions">
              <button onClick={() => test(command)} aria-label={`Test ${command.phrase}`} className={testing === command.id ? 'testing' : ''}>{testing === command.id ? <Radio size={17} /> : <Volume2 size={17} />}</button>
              <button onClick={() => setCommands((current) => current.filter((item) => item.id !== command.id))} aria-label={`Delete ${command.phrase}`}><Trash2 size={17} /></button>
            </div>
          </article>
        ))}
      </div>
      <div className="notice notice-gold"><CheckCircle2 size={18} /><span>Use a phrase you can say clearly under stress. Avoid short phrases that may occur in normal conversation.</span></div>
      <Modal open={open} onClose={() => setOpen(false)} title="Add emergency phrase">
        <form className="stack-form" onSubmit={submit}>
          <label className="field"><span>Command phrase</span><div className="input-wrap"><Mic size={18} /><input value={phrase} onChange={(event) => setPhrase(event.target.value)} placeholder="e.g. Help Help Help" maxLength={40} autoFocus /></div></label>
          <p className="form-help">The phrase should be 2–5 words, easy to shout, and distinct from everyday speech.</p>
          <button className="button button-primary button-full" type="submit"><Plus size={17} /> Save phrase</button>
        </form>
      </Modal>
    </div>
  );
}
