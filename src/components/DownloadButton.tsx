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
          <div><strong>THRINETRA</strong><span>Kotlin Android · Version 0.2.20 test build</span></div>
        </div>
        <div className="install-options">
          <div className="install-option">
            <span className="install-icon"><Smartphone size={22} /></span>
            <div><strong>Android APK · 65.6 MB</strong><p>For Android 9+ (API 26), ARM phones. Opens the complete THRINETRA app with a continuous offline Vosk voice listener, synced trusted contacts, persistent login, SMS/GPS SOS, retries, widget and a floating native SOS button after sign-in. Version 0.2.20 uses the new Render service and GitHub-hosted APK. It moves every required permission into the single SOS Protection toggle, adds push-token status and a local notification test, and fixes incoming-call ringing to use Android’s media-playback service type.</p></div>
            <Check size={18} className="text-gold" />
          </div>
          <div className="install-option">
            <span className="install-icon"><MonitorSmartphone size={22} /></span>
            <div><strong>Install on this device</strong><p>Use your browser menu → “Add to Home Screen” for the app-like PWA. The PWA cannot provide the same locked-screen SMS and microphone features.</p></div>
          </div>
        </div>
        <div className="notice notice-gold"><ShieldAlert size={18} /><span><strong>Test build, not a production safety service.</strong> The offline phrase engine passed host audio tests, but no physical-device test has been completed in this workspace. Do not rely on this APK until SMS, GPS, locked-screen, false-positive and battery behaviour pass real-device drills.</span></div>
        <div className="notice"><ShieldAlert size={18} /><span><strong>Updating from 0.2.4 or earlier?</strong> Version 0.2.20 uses the same replacement debug signing key as 0.2.8. Uninstall the old THRINETRA app once before installing this version. This clears local Android settings; your web account remains.</span></div>
        <a className="button button-primary button-full" href="https://github.com/chakribabu89-oss/thrinetra/releases/download/v0.2.20/THRINETRA-0.2.20-debug.apk" download>Download Android APK</a>
        <a className="button button-secondary button-full" href="/THRINETRA_BUILD_GUIDE.md" download><FileText size={17} /> Download build, permission & hosting guide</a>
        <p className="install-hash">SHA-256: <code>2d561dfa698f8eb2ed8548ddfed4e927964a3d04c597c2fad03023f34482ab00</code></p>
      </Modal>
    </>
  );
}
