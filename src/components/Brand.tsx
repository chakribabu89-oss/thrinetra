import { ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

export function TrinetraMark({ size = 42, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <path d="M6 31C13.4 18.6 22.2 12 32 12s18.6 6.6 26 19c-7.4 12.4-16.2 19-26 19S13.4 43.4 6 31Z" stroke="currentColor" strokeWidth="3" />
      <path d="M14 30c5.7-7.6 11.7-11.4 18-11.4S44.3 22.4 50 30c-5.7 7.6-11.7 11.4-18 11.4S19.7 37.6 14 30Z" stroke="currentColor" strokeWidth="2" opacity=".65" />
      <circle cx="32" cy="30" r="8" fill="currentColor" />
      <circle cx="34.5" cy="27.5" r="2.3" fill="#071A33" />
      <path d="M32 7v7M23 9l2.2 5.5M41 9l-2.2 5.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="32" cy="4.5" r="2.5" fill="#E63946" />
      <path d="M11 43c7.5 7.8 14.8 11.7 21 11.7S45.5 50.8 53 43" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".55" />
    </svg>
  );
}

export function BrandLockup({ compact = false, light = false, to = '/' }: { compact?: boolean; light?: boolean; to?: string }) {
  return (
    <Link to={to} className={`brand-lockup ${light ? 'brand-light' : ''}`} aria-label="THRINETRA home">
      <span className="brand-symbol"><TrinetraMark size={compact ? 34 : 44} /></span>
      <span className="brand-type">
        <strong>THRINETRA</strong>
        {!compact && <small>STAY SAFE · STAY ALERT · STAY EMPOWERED</small>}
      </span>
    </Link>
  );
}

export function AppIcon({ size = 48 }: { size?: number }) {
  return <img src="/assets/thrinetra-icon.png" width={size} height={size} alt="THRINETRA app icon" className="app-icon" />;
}

export function VerifiedBadge({ label = 'CISF verified' }: { label?: string }) {
  return <span className="verified-badge"><ShieldCheck size={13} /> {label}</span>;
}
