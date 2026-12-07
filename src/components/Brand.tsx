import { ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

export function TrinetraMark({ size = 42, className = '' }: { size?: number; className?: string }) {
  return (
    <img
      src="/assets/thrinetra-icon.png"
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      className={`trinetra-mark ${className}`}
    />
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
