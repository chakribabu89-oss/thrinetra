import { AnimatePresence, motion } from 'framer-motion';
import { BatteryFull, Bell, BookOpen, Grid2X2, Home, LockKeyhole, ShieldCheck, Signal, Wifi, type LucideIcon } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useApp } from '../context/AppContext';
import { BrandLockup, TrinetraMark } from './Brand';

export function StatusBar() {
  return (
    <div className="status-bar">
      <span>9:41</span>
      <div className="status-icons"><Signal size={13} /><Wifi size={13} /><BatteryFull size={16} /></div>
    </div>
  );
}

export function ScreenHeader({ title, subtitle, action, back = false }: { title: string; subtitle?: string; action?: ReactNode; back?: boolean }) {
  return (
    <header className="screen-header">
      <div>
        {back && <Link to="/app/home" className="back-link">← Back</Link>}
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

const navItems: { to: string; label: string; icon: LucideIcon; match: (path: string) => boolean }[] = [
  { to: '/app/home', label: 'Home', icon: Home, match: (path) => path === '/app/home' || path === '/app/nearby' || path === '/app/contacts' || path === '/app/commands' },
  { to: '/app/safety', label: 'Safety', icon: ShieldCheck, match: (path) => path === '/app/safety' || path === '/app/settings' },
  { to: '/app/alerts', label: 'Alerts', icon: Bell, match: (path) => path === '/app/alerts' },
  { to: '/app/guide', label: 'Guide', icon: BookOpen, match: (path) => path === '/app/guide' || path === '/app/support' },
  { to: '/app/more', label: 'More', icon: Grid2X2, match: (path) => path === '/app/more' || path === '/app/profile' || path === '/app/reports' || path === '/app/officers' },
];

export function BottomNav() {
  const location = useLocation();
  const { unreadAlerts } = useApp();
  return (
    <nav className="bottom-nav" aria-label="Primary navigation">
      {navItems.map(({ to, label, icon: Icon, match }) => {
        const active = match(location.pathname);
        return (
          <Link key={to} to={to} className={`bottom-nav-item ${active ? 'active' : ''}`}>
            <span className="nav-icon"><Icon size={20} strokeWidth={active ? 2.4 : 1.8} />{label === 'Alerts' && unreadAlerts > 0 && <i>{unreadAlerts}</i>}</span>
            <small>{label}</small>
          </Link>
        );
      })}
    </nav>
  );
}

export function PhoneFrame({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`phone-frame ${className}`}>
      <div className="phone-speaker" />
      <div className="phone-screen">{children}</div>
    </div>
  );
}

export function MobileLayout({ children }: { children: ReactNode }) {
  const location = useLocation();
  return (
    <div className="app-stage">
      <aside className="app-aside">
        <BrandLockup light to="/" />
        <div className="aside-copy">
          <span className="eyebrow">CISF WOMEN SAFETY NETWORK</span>
          <h2>A safer shift starts with a connected sisterhood.</h2>
          <p>Every screen in this preview is interactive. Explore SOS, nearby colleagues, anonymous reporting and official support.</p>
        </div>
        <div className="aside-points">
          <span><ShieldCheck size={17} /> Consent-first location sharing</span>
          <span><LockKeyhole size={17} /> Invitation-only member access</span>
          <span><TrinetraMark size={18} /> Designed around real CISF workflows</span>
        </div>
        <Link to="/" className="aside-back">← Back to public website</Link>
      </aside>
      <div className="app-device-wrap">
        <PhoneFrame>
          <div className="mobile-app">
            <StatusBar />
            <AnimatePresence mode="wait">
              <motion.main
                key={location.pathname}
                className="app-content"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.18 }}
              >
                {children}
              </motion.main>
            </AnimatePresence>
            <BottomNav />
          </div>
        </PhoneFrame>
        <p className="device-caption">Interactive product preview · Demo data only</p>
      </div>
    </div>
  );
}
