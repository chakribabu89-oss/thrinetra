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
          <div><strong>THRINETRA</strong><span>Kotlin Android · Version 0.2.1 test build</span></div>
        </div>
        <div className="install-options">
          <div className="install-option">
            <span className="install-icon"><Smartphone size={22} /></span>
            <div><strong>Android APK · 870 KB</strong><p>For Android 9+ (API 26). Opens the complete THRINETRA home and inner screens, with native voice-listener onboarding, SMS/GPS SOS, retries, widget and a floating native SOS button.</p></div>
            <Check size={18} className="text-gold" />
          </div>
          <div className="install-option">
            <span className="install-icon"><MonitorSmartphone size={22} /></span>
            <div><strong>Install on this device</strong><p>Use your browser menu → “Add to Home Screen” for the app-like PWA. The PWA cannot provide the same locked-screen SMS and microphone features.</p></div>
          </div>
        </div>
        <div className="notice notice-gold"><ShieldAlert size={18} /><span><strong>Test build, not a production safety service.</strong> No physical-device test has been completed in this workspace. Android may ask you to allow installation from your browser. Do not rely on this APK until SMS, GPS, locked-screen and battery behaviour pass real-device drills.</span></div>
        <a className="button button-primary button-full" href="/downloads/THRINETRA-0.2.1-debug.apk" download>Download Android APK</a>
        <a className="button button-secondary button-full" href="/THRINETRA_BUILD_GUIDE.md" download><FileText size={17} /> Download build, permission & hosting guide</a>
        <p className="install-hash">SHA-256: <code>658002c89b4c6450b82924d195f72369be3f7cb70bc862fe53476afc6d900025</code></p>
      </Modal>
    </>
  );
}
