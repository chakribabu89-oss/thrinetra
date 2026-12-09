import { useState } from 'react';
import { ArrowDownToLine, Check, FileText, MonitorSmartphone, ShieldAlert, Smartphone } from 'lucide-react';
import { Modal } from './UI';

export function DownloadButton({ className = '', label = 'Download app' }: { className?: string; label?: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button className={`button button-primary ${className}`} onClick={() => setOpen(true)}>
        <ArrowDownToLine size={18} /> {label}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Take THRINETRA with you">
        <div className="install-preview">
          <img src="/assets/thrinetra-icon.png" alt="THRINETRA" />
          <div><strong>THRINETRA</strong><span>Kotlin Android · Version 0.2.19 test build</span></div>
        </div>
        <div className="install-options">
          <div className="install-option">
            <span className="install-icon"><Smartphone size={22} /></span>
            <div><strong>Android APK · 65.6 MB</strong><p>For Android 9+ (API 26), ARM phones. Opens the complete THRINETRA app with a continuous offline Vosk voice listener, synced trusted contacts, persistent login, SMS/GPS SOS, retries, widget and a floating native SOS button after sign-in. Version 0.2.19 moves every required permission into the single SOS Protection toggle, adds push-token status and a local notification test, and fixes incoming-call ringing to use Android’s media-playback service type.</p></div>
            <Check size={18} className="text-gold" />
          </div>
          <div className="install-option">
            <span className="install-icon"><MonitorSmartphone size={22} /></span>
            <div><strong>Install on this device</strong><p>Use your browser menu → “Add to Home Screen” for the app-like PWA. The PWA cannot provide the same locked-screen SMS and microphone features.</p></div>
          </div>
        </div>
        <div className="notice notice-gold"><ShieldAlert size={18} /><span><strong>Test build, not a production safety service.</strong> The offline phrase engine passed host audio tests, but no physical-device test has been completed in this workspace. Do not rely on this APK until SMS, GPS, locked-screen, false-positive and battery behaviour pass real-device drills.</span></div>
        <div className="notice"><ShieldAlert size={18} /><span><strong>Updating from 0.2.4 or earlier?</strong> Version 0.2.19 uses the same replacement debug signing key as 0.2.8. Uninstall the old THRINETRA app once before installing this version. This clears local Android settings; your web account remains.</span></div>
        <a className="button button-primary button-full" href="/downloads/THRINETRA-0.2.19-debug.apk" download>Download Android APK</a>
        <a className="button button-secondary button-full" href="/THRINETRA_BUILD_GUIDE.md" download><FileText size={17} /> Download build, permission & hosting guide</a>
        <p className="install-hash">SHA-256: <code>90607dddf107712f064180d8652ae8c6f46262e2db451bd2d4dd6b111d678790</code></p>
      </Modal>
    </>
  );
}
