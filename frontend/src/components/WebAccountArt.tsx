/* Goal 09.6 C1 — Consolidated Proposal C ("Altar do Selo") Geometric Heraldry & Icons
 * Strict Pixel Arcano Clean discipline: crisp inline SVGs, zero emojis, unique SVG IDs.
 */
import React, { useId } from 'react';
import type { BootstrapDTO } from '../types/game';

export type AccountVisualTone = 'none' | 'visitor' | 'registered' | 'entry' | 'signout' | 'delete';

export function resolveAccountTone(
  account: BootstrapDTO['account'],
  entryMode: boolean,
  confirm: 'signout' | 'delete' | null,
): AccountVisualTone {
  if (entryMode) return 'entry';
  if (confirm === 'delete') return 'delete';
  if (confirm === 'signout') return 'signout';
  return account ?? 'none';
}

export const GoogleSealIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path
      d="M17.6 10.2c0-.6-.05-1.2-.16-1.76H10v3.34h4.27c-.19 1-.76 1.85-1.61 2.42v2.01h2.6c1.52-1.4 2.34-3.47 2.34-6.01z"
      fill="currentColor"
      opacity="0.92"
    />
    <path
      d="M10 18c2.17 0 3.99-.72 5.32-1.95l-2.6-2.01c-.72.48-1.64.77-2.72.77-2.09 0-3.86-1.41-4.5-3.31H2.82v2.07A8 8 0 0 0 10 18z"
      fill="currentColor"
      opacity="0.78"
    />
    <path
      d="M5.5 11.5a4.82 4.82 0 0 1 0-3.02V6.41H2.82a8 8 0 0 0 0 7.16l2.68-2.07z"
      fill="currentColor"
      opacity="0.64"
    />
    <path
      d="M10 5.18c1.18 0 2.24.41 3.07 1.2l2.3-2.3A7.96 7.96 0 0 0 10 2a8 8 0 0 0-7.18 4.41L5.5 8.48c.64-1.9 2.41-3.3 4.5-3.3z"
      fill="currentColor"
      opacity="0.96"
    />
  </svg>
);

export const DoorExitIcon: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="square" aria-hidden="true">
    <path d="M11.5 3.5H4.5v13h7" />
    <path d="M9.5 10h7.2" />
    <path d="M14 6.8L17.2 10L14 13.2" />
  </svg>
);

export const TrashSealIcon: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="square" aria-hidden="true">
    <path d="M3.5 5.5h13" />
    <path d="M7.5 3.5h5" />
    <path d="M5.5 5.5l.8 11h7.4l.8-11" />
    <line x1="8.3" y1="8.5" x2="8.3" y2="13.5" />
    <line x1="11.7" y1="8.5" x2="11.7" y2="13.5" />
  </svg>
);

export const ScrollDocIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
    <path d="M5.5 3.5h8.5l2.5 2.5v10.5h-11V3.5z" fill="currentColor" fillOpacity="0.12" />
    <polyline points="14,3.5 14,6 16.5,6" />
    <line x1="8" y1="9.2" x2="13.8" y2="9.2" />
    <line x1="8" y1="12.2" x2="13.8" y2="12.2" />
  </svg>
);

export const QuillFeedbackIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
    <path d="M16.5 3.5c-4.2.4-7.8 2.9-9.8 6.8l-1.7 4.7 4.7-1.7c3.9-2 6.4-5.6 6.8-9.8z" fill="currentColor" fillOpacity="0.14" />
    <path d="M5 15l5.5-5.5" />
    <line x1="3.5" y1="16.5" x2="13" y2="16.5" opacity="0.65" />
  </svg>
);

const AccountSealMedallion: React.FC<{ tone: AccountVisualTone; size?: number }> = ({
  tone,
  size = 48,
}) => {
  const uid = useId();
  const palette: Record<AccountVisualTone, { bg1: string; bg2: string; rim: string; ink: string }> = {
    none: { bg1: '#232c44', bg2: '#0f1422', rim: '#9ba9c6', ink: '#d8e2f5' },
    visitor: { bg1: '#185c48', bg2: '#0a2920', rim: '#4be3a0', ink: '#d6ffec' },
    registered: { bg1: '#6e4e18', bg2: '#2c1e08', rim: '#f0cf7b', ink: '#fff3c4' },
    entry: { bg1: '#144468', bg2: '#091f33', rim: '#5bd6ff', ink: '#dcf7ff' },
    signout: { bg1: '#6b4714', bg2: '#2d1c06', rim: '#f0be59', ink: '#ffefc2' },
    delete: { bg1: '#7c1a2d', bg2: '#2d0811', rim: '#fb7185', ink: '#ffe1e6' },
  };
  const c = palette[tone];

  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id={`wa-seal-bg-${uid}`} cx="50%" cy="35%" r="65%">
          <stop offset="0%" stopColor={c.bg1} />
          <stop offset="100%" stopColor={c.bg2} />
        </radialGradient>
      </defs>
      <polygon
        points="24,2.5 39,9 45.5,24 39,39 24,45.5 9,39 2.5,24 9,9"
        fill={`url(#wa-seal-bg-${uid})`}
        stroke={c.rim}
        strokeWidth="1.75"
      />
      <polygon
        points="24,6.5 36.2,11.8 41.5,24 36.2,36.2 24,41.5 11.8,36.2 6.5,24 11.8,11.8"
        fill="none"
        stroke={c.rim}
        strokeOpacity="0.4"
        strokeWidth="1"
      />
      {tone === 'none' && (
        <g stroke={c.ink} strokeWidth="1.8" fill="none">
          <circle cx="24" cy="20" r="4.8" />
          <path d="M16 34.5c1.3-4 4.1-6.3 8-6.3s6.7 2.3 8 6.3" strokeLinecap="round" />
        </g>
      )}
      {tone === 'visitor' && (
        <g stroke={c.ink} strokeWidth="1.75" fill="none">
          <path d="M18 14.5h12l2.5 4.5-8.5 14.5L15.5 19l2.5-4.5z" fill={c.rim} fillOpacity="0.18" />
          <polygon points="24,18 26.8,22 24,26 21.2,22" fill={c.ink} stroke="none" />
        </g>
      )}
      {tone === 'registered' && (
        <g>
          <polygon
            points="24,11.5 27.2,19.4 35.5,20 29,25.4 31.1,33.5 24,29 16.9,33.5 19,25.4 12.5,20 20.8,19.4"
            fill={c.rim}
            fillOpacity="0.28"
            stroke={c.ink}
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
          <circle cx="24" cy="23.5" r="2.6" fill={c.ink} />
        </g>
      )}
      {tone === 'entry' && (
        <g stroke={c.ink} strokeWidth="1.7" fill="none">
          <path d="M16.5 34V21.5c0-5 3.4-8.5 7.5-10 4.1 1.5 7.5 5 7.5 10V34" fill={c.rim} fillOpacity="0.16" />
          <line x1="14" y1="34" x2="34" y2="34" />
          <polygon points="24,19 27,23 24,27 21,23" fill={c.ink} stroke="none" />
        </g>
      )}
      {tone === 'signout' && (
        <g stroke={c.ink} strokeWidth="1.8" fill="none" strokeLinecap="square">
          <path d="M24 15h-7.5v18H24" />
          <line x1="21" y1="24" x2="32.5" y2="24" />
          <polyline points="28.5,19.5 33,24 28.5,28.5" />
        </g>
      )}
      {tone === 'delete' && (
        <g stroke={c.ink} strokeWidth="1.85" fill="none" strokeLinejoin="round">
          <polygon points="24,13 35.5,33.5 12.5,33.5" fill={c.rim} fillOpacity="0.22" />
          <line x1="24" y1="20.5" x2="24" y2="27" strokeLinecap="round" />
          <circle cx="24" cy="30.2" r="1.2" fill={c.ink} stroke="none" />
        </g>
      )}
    </svg>
  );
};

/* Gothic Pointed-Arch Portal Crown SVG (Proposal C — Altar do Selo) */
export const GothicPortalCrestArt: React.FC<{ tone: AccountVisualTone }> = ({ tone }) => {
  const uid = useId();
  const accent: Record<AccountVisualTone, { glow: string; line: string; gem: string; inner: string }> = {
    none: { glow: '#7b90ba', line: '#9db0d4', gem: '#cbd8f2', inner: '#151c2e' },
    visitor: { glow: '#4be3a0', line: '#5be8ab', gem: '#c5ffdf', inner: '#0c2f24' },
    registered: { glow: '#f0cf7b', line: '#f5d88a', gem: '#fff6d6', inner: '#2e2009' },
    entry: { glow: '#5bd6ff', line: '#78dfff', gem: '#def8ff', inner: '#0b263d' },
    signout: { glow: '#f0be59', line: '#f5c86e', gem: '#fff0c4', inner: '#2f1d07' },
    delete: { glow: '#fb7185', line: '#ff8da0', gem: '#ffe1e6', inner: '#330a15' },
  };
  const a = accent[tone];

  return (
    <svg
      className="wa-arch-svg"
      viewBox="0 0 360 104"
      fill="none"
      aria-hidden="true"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <radialGradient id={`wa-arch-halo-${uid}`} cx="50%" cy="62%" r="52%">
          <stop offset="0%" stopColor={a.glow} stopOpacity="0.34" />
          <stop offset="58%" stopColor={a.glow} stopOpacity="0.08" />
          <stop offset="100%" stopColor={a.glow} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`wa-arch-vault-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={a.inner} />
          <stop offset="100%" stopColor="#090d19" />
        </linearGradient>
      </defs>

      <ellipse cx="180" cy="64" rx="158" ry="48" fill={`url(#wa-arch-halo-${uid})`} />

      <line x1="16" y1="88" x2="128" y2="88" stroke={a.line} strokeOpacity="0.32" strokeWidth="1" />
      <line x1="232" y1="88" x2="344" y2="88" stroke={a.line} strokeOpacity="0.32" strokeWidth="1" />
      <line x1="36" y1="94" x2="120" y2="94" stroke={a.line} strokeOpacity="0.16" strokeWidth="1" />
      <line x1="240" y1="94" x2="324" y2="94" stroke={a.line} strokeOpacity="0.16" strokeWidth="1" />
      <polygon points="24,88 28,84 32,88 28,92" fill={a.line} fillOpacity="0.5" />
      <polygon points="328,88 332,84 336,88 332,92" fill={a.line} fillOpacity="0.5" />

      <path
        d="M132 96V56c0-22 18-39 48-49 30 10 48 27 48 49v40"
        fill={`url(#wa-arch-vault-${uid})`}
        stroke={a.line}
        strokeWidth="1.6"
        strokeOpacity="0.82"
      />
      <path
        d="M140 96V58c0-18 15-32 40-41 25 9 40 23 40 41v38"
        fill="none"
        stroke={a.line}
        strokeWidth="1"
        strokeOpacity="0.36"
      />
      <polygon points="180,2 186,9 180,16 174,9" fill={a.gem} stroke={a.line} strokeWidth="1" />

      <g transform="translate(156, 36)">
        <AccountSealMedallion tone={tone} size={48} />
      </g>
    </svg>
  );
};
