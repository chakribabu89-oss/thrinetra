import { useId } from 'react';

export function RedFlagIcon({ size = 24, className = '' }: { size?: number; className?: string }) {
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const gradientId = `red-flag-gradient-${id}`;
  const glowId = `red-flag-glow-${id}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={gradientId} x1="14" y1="8" x2="38" y2="38" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FF9A7A" />
          <stop offset=".28" stopColor="#FF4D3D" />
          <stop offset=".68" stopColor="#FF1F2D" />
          <stop offset="1" stopColor="#C90D2A" />
        </linearGradient>
        <filter id={glowId} x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="2.4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g filter={`url(#${glowId})`}>
        <path d="M13 7.5V40" stroke="#FF5A4F" strokeWidth="3.2" strokeLinecap="round" />
        <path
          d="M14.5 9.2C22.2 5.4 29.2 12.7 37.2 9.1V25.2C29.3 28.8 22.2 21.5 14.5 25.3V9.2Z"
          fill={`url(#${gradientId})`}
        />
        <path
          d="M15.2 9.7C22.5 6.4 29.1 13.1 36.5 9.8"
          stroke="#FFC0B5"
          strokeWidth="1.15"
          strokeLinecap="round"
          opacity=".78"
        />
      </g>
    </svg>
  );
}
