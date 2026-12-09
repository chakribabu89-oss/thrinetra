import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Headphones,
  LocateFixed,
  MapPin,
  MessageCircle,
  Mic,
  Navigation,
  Phone,
  Pencil,
  Plus,
  Settings2,
  Siren,
  ThumbsUp,
  Users,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { RedFlagIcon } from '../components/RedFlagIcon';
import { Modal, StatusPill } from '../components/UI';
import { useApp } from '../context/AppContext';
import type { Shift } from '../data';
import { useNativeVoiceStatus } from '../useNativeVoiceStatus';
import { getNativeBridge } from '../native';

function RedFlagPortrait() {
  return (
    <span className="home-redflag-portrait" aria-hidden="true">
      <img src="/assets/redflag-portrait.png" alt="" />
    </span>
  );
}

const wavePrimary = 'M-4 5 C72 38 318 38 394 5';
const waveSecondary = 'M-4 5 C72 29 318 29 394 5';
const waveFinePrimary = 'M-4 10 C72 43 318 43 394 10';
const waveFineSecondary = 'M-4 10 C72 35 318 35 394 10';

export default function Home() {
  const { user, updateUser, contacts, reports, settings, startSOS, cancelSOS, emergency, showToast, liveMode } = useApp();
  const nativeVoice = useNativeVoiceStatus();
  const reduceMotion = useReducedMotion();
  const waveTransition = reduceMotion
    ? { duration: 0 }
    : { duration: 6.5, repeat: Infinity, ease: 'easeInOut' as const };
  const nativeMode = Boolean(getNativeBridge());
  const voiceActive = nativeVoice.isNative ? nativeVoice.listening : settings.voiceTrigger;
  const voiceLabel = nativeVoice.isNative ? nativeVoice.command : 'Help Help Help';
  const [sosOpen, setSosOpen] = useState(false);
  const [countdown, setCountdown] = useState(3);
  const [locationOpen, setLocationOpen] = useState(false);
  const [savingShift, setSavingShift] = useState(false);
  const started = useRef(false);
  const featured = reports[0];

  useEffect(() => {
    if (!liveMode || user.id === 'session-loading') return;
    try { getNativeBridge()?.onHomeScreenReady?.(); } catch { /* Older APKs do not need this bridge call. */ }
  }, [liveMode, user.id]);

  useEffect(() => {
    if (!sosOpen || emergency.active) return;
    started.current = false;
    setCountdown(3);
    const interval = window.setInterval(() => {
      setCountdown((current) => {
        if (current <= 1) {
          window.clearInterval(interval);
          if (!started.current) {
            started.current = true;
            startSOS();
          }
          return 0;
        }
        return current - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [sosOpen, emergency.active, startSOS]);

  const closeSOS = () => {
    if (emergency.active) cancelSOS();
    setSosOpen(false);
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
    <div className="screen home-screen home-exact">
      <section className="home-hero-banner" aria-label="THRINETRA — Stay Safe, Alert, Empowered">
        <img src="/assets/thrinetra-home-header.png" alt="CISF women officer, trinetra eye emblem and THRINETRA banner" />
        <div className="home-wave-divider" aria-hidden="true">
          <motion.svg viewBox="0 0 390 44" preserveAspectRatio="none">
            <defs>
              <filter id="homeWaveGlow" x="-20%" y="-120%" width="140%" height="340%">
                <feGaussianBlur stdDeviation="3.2" />
              </filter>
            </defs>
            <motion.path
              className="home-wave-glow"
              vectorEffect="non-scaling-stroke"
              initial={{ d: wavePrimary }}
              d={wavePrimary}
              animate={reduceMotion ? { d: wavePrimary } : { d: [wavePrimary, waveSecondary, wavePrimary] }}
              transition={waveTransition}
            />
            <motion.path
              className="home-wave-line"
              vectorEffect="non-scaling-stroke"
              initial={{ d: wavePrimary }}
              d={wavePrimary}
              animate={reduceMotion ? { d: wavePrimary } : { d: [wavePrimary, waveSecondary, wavePrimary] }}
              transition={waveTransition}
            />
            <motion.path
              className="home-wave-fine"
              vectorEffect="non-scaling-stroke"
              initial={{ d: waveFinePrimary }}
              d={waveFinePrimary}
              animate={reduceMotion ? { d: waveFinePrimary } : { d: [waveFinePrimary, waveFineSecondary, waveFinePrimary] }}
              transition={reduceMotion ? { duration: 0 } : { ...waveTransition, duration: 7.4, delay: 0.35 }}
            />
          </motion.svg>
        </div>
      </section>

      <section className="home-sos-row">
        <Link to="/app/profile" className="home-status-card home-profile-card" aria-label={`Open profile for ${user.username}`}>
          <span className="home-status-copy"><strong>{user.username}</strong><small>{user.line}</small></span>
          <ChevronRight className="home-status-chevron" size={13} />
        </Link>

        <div className="home-sos-center">
          <button className="home-sos-button" type="button" onClick={() => setSosOpen(true)} aria-label="Activate emergency SOS">
            <img src="/assets/sos-button-reference.png" alt="" draggable={false} />
          </button>
          <div className="home-sos-command"><strong>“{voiceLabel}”</strong></div>
        </div>

        <div className="home-status-card home-shift-card">
          <div className="home-shift-heading">
            <span className="home-status-copy"><strong>Shift</strong><small>{savingShift ? 'Saving…' : 'A, B, C'}</small></span>
          </div>
          <div className="home-shift-options" role="group" aria-label="Select shift">
            {(['A Shift', 'B Shift', 'C Shift'] as Shift[]).map((shift) => (
              <button
                type="button"
                key={shift}
                className={user.shift === shift ? 'active' : ''}
                disabled={savingShift}
                onClick={() => void changeShift(shift)}
                aria-label={`Switch to ${shift}`}
                aria-pressed={user.shift === shift}
              >
                {shift[0]}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="home-quick-actions" aria-label="Quick actions">
        <Link to="/app/commands" className="home-quick-action">
          <span className="home-quick-icon"><Mic size={23} /></span>
          <strong>My Voice<br />Commands</strong>
          <small>(e.g. Help)</small>
          <ArrowRight size={13} />
        </Link>
        <Link to="/app/contacts" className="home-quick-action">
          <span className="home-quick-icon"><Users size={23} /></span>
          <strong>Trusted<br />Contacts</strong>
          <small>(1–4 People)</small>
          <ArrowRight size={13} />
        </Link>
        <Link to="/app/reports" className="home-quick-action">
          <span className="home-quick-icon"><RedFlagIcon size={25} /></span>
          <strong>Red Flag<br />Report</strong>
          <small>(Misbehavior)</small>
          <ArrowRight size={13} />
        </Link>
        <Link to="/app/nearby" className="home-quick-action home-quick-nearby">
          <span className="home-quick-icon home-nearby-icon"><Users size={21} /><MapPin size={11} /></span>
          <strong>Nearby<br />Friends</strong>
          <small>Manage Friends</small>
          <ArrowRight size={13} />
        </Link>
      </section>

      <section className="home-trusted-card">
        <div className="home-trusted-heading">
          <div><Users size={19} /><h2>Trusted Persons</h2></div>
          <Link to="/app/contacts"><Pencil size={13} /> Edit</Link>
        </div>
        <div className="home-trusted-grid">
          {contacts.slice(0, 4).map((contact) => (
            <Link to="/app/contacts" className="home-trusted-person" key={contact.id}>
              <span className="home-trusted-avatar">{contact.name[0]}{contact.verified && <i><Check size={9} strokeWidth={3} /></i>}</span>
              <strong>{contact.name}</strong>
              <small>{contact.phone}</small>
            </Link>
          ))}
          {Array.from({ length: Math.max(0, 4 - contacts.length) }).map((_, index) => (
            <Link to="/app/contacts" className="home-trusted-person home-trusted-add" key={`add-${index}`}>
              <span className="home-trusted-avatar"><Plus size={21} /></span>
              <strong>Add</strong>
              <small>(Optional)</small>
            </Link>
          ))}
        </div>
      </section>

      {featured && (
        <section className="home-redflag-section">
          <div className="home-redflag-heading">
            <div><RedFlagIcon size={22} /><h2>Red Flag Board</h2></div>
            <Link to="/app/reports">View All <ArrowRight size={13} /></Link>
          </div>
          <Link to="/app/reports" className="home-redflag-card">
            <RedFlagPortrait />
            <div className="home-redflag-copy">
              <div className="home-redflag-title"><strong>{featured.person}</strong><span>({featured.role.replace('·', '-')})</span></div>
              <div className="home-redflag-meta"><span><ThumbsUp size={13} /> {featured.votes} Votes</span><span><MessageCircle size={13} /> {featured.comments.length} Comments</span></div>
              <p>{featured.reason}</p>
            </div>
            <span className="home-redflag-stamp">RED<br />FLAG</span>
          </Link>
        </section>
      )}

      <section className="home-utility-grid" aria-label="Emergency utilities">
        <a href="tel:112" className="home-utility-card home-utility-police"><span><Phone size={22} /></span><strong>Call Police</strong><small>(Direct)</small></a>
        <button className="home-utility-card" onClick={() => setLocationOpen(true)}><span><Navigation size={22} /></span><strong>Live Location</strong><small>(Share)</small></button>
        <Link to="/app/guide" className="home-utility-card"><span><BookOpen size={22} /></span><strong>Emergency Guide</strong><small>&nbsp;</small></Link>
        <Link to="/app/support" className="home-utility-card"><span><Headphones size={22} /></span><strong>24×7 Support</strong><small>&nbsp;</small></Link>
      </section>

      <Modal open={sosOpen} onClose={closeSOS} title={emergency.active ? 'Emergency SOS active' : 'Activate emergency SOS?'}>
        {!emergency.active ? (
          <>
            <div className="sos-modal-hero"><span><Siren size={38} /></span><strong>{countdown}</strong><p>Sending in {countdown} second{countdown === 1 ? '' : 's'}</p></div>
            <div className="sos-checklist">
              <p><CheckCircle2 size={17} /> Locate your current GPS position</p>
              <p><CheckCircle2 size={17} /> {nativeMode ? `Send SMS with your location to ${contacts.length} trusted contacts` : liveMode ? `Record a server receipt for ${contacts.length} trusted contacts` : `Simulate an alert for ${contacts.length} trusted contacts`}</p>
              <p><CheckCircle2 size={17} /> Open emergency assistance options</p>
            </div>
            <div className="notice notice-red"><AlertTriangle size={18} /><span>{nativeMode ? 'Android will send the SOS by SMS and queue a server receipt. SMS handed to the carrier is not proof of delivery. Call 112 in immediate danger.' : liveMode ? 'The backend records SOS receipt, but this browser does not send SMS or prove contact delivery. Call 112 in immediate danger.' : 'This web preview is a demonstration. Use the native Android app for real SMS/GPS SOS after device testing.'}</span></div>
            <div className="modal-actions"><button className="button button-secondary" onClick={closeSOS}>Cancel</button><button className="button button-danger" onClick={startSOS}>Send now</button></div>
          </>
        ) : (
          <>
            <div className={`sos-status-hero stage-${emergency.stage}`}>
              <span>{emergency.stage === 'delivered' ? <CheckCircle2 size={42} /> : <LocateFixed size={42} />}</span>
              <h3>{emergency.stage === 'locating' ? 'Finding your location…' : emergency.stage === 'sending' ? (nativeMode ? 'Android is locating and sending SMS…' : liveMode ? 'Recording SOS with the server…' : 'Alerting your safety circle…') : (nativeMode ? 'Android SOS activated' : liveMode ? 'SOS received by server' : 'Demo alert delivered')}</h3>
              <p>{emergency.stage === 'delivered' ? (nativeMode ? 'Android is processing your location, SMS and server queue. Contact delivery is not confirmed.' : liveMode ? 'Server receipt is recorded. Contact delivery is not confirmed.' : `${contacts.length} trusted contacts were notified in this simulation.`) : 'Keep this screen open. You can still call 112.'}</p>
            </div>
            <div className="emergency-progress">
              <div className="done"><span><Check size={14} /></span><strong>SOS triggered</strong></div>
              <div className={emergency.stage !== 'locating' ? 'done' : ''}><span>{emergency.stage !== 'locating' ? <Check size={14} /> : <LocateFixed size={14} />}</span><strong>Location</strong></div>
              <div className={emergency.stage === 'delivered' ? 'done' : ''}><span>{emergency.stage === 'delivered' ? <Check size={14} /> : <BellRing size={14} />}</span><strong>{nativeMode ? 'SMS + server queue' : liveMode ? 'Server receipt' : 'Contacts'}</strong></div>
            </div>
            <a className="button button-danger button-full" href="tel:112"><Phone size={18} /> Call 112 now</a>
            <button className="button button-ghost button-full" onClick={closeSOS}>I am safe · Close alert</button>
          </>
        )}
      </Modal>

      <Modal open={locationOpen} onClose={() => setLocationOpen(false)} title="Share live location">
        <div className="location-card">
          <div className="location-radar"><MapPin size={30} /><i /><i /><i /></div>
          <div><StatusPill tone="green"><Check size={12} /> Location ready</StatusPill><h3>Rajiv Chowk · Blue Line</h3><p>Approximate location · 12 m accuracy</p></div>
        </div>
        <p className="form-help">Choose who can see your location and for how long. Sharing stops automatically when the timer ends.</p>
        <div className="duration-options">{[15, 30, 60].map((minutes) => <button key={minutes} className="button button-secondary">{minutes} min</button>)}</div>
        <button className="button button-primary button-full" onClick={() => { setLocationOpen(false); showToast('Demo location link shared with your trusted contacts.'); }}><Navigation size={17} /> Share with trusted contacts</button>
      </Modal>
    </div>
  );
}
