import { useI18n } from '../i18n';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { version as productVersion } from '../../package.json';
import type { BootstrapDTO, JourneyOverviewDTO } from '../types/game';
import { AmbientParticles } from './AmbientParticles';
import { ChevronsRightIcon, CodexIcon, LabChartIcon, SettingsIcon } from './ArcaneIcons';
import { PortalGateArt } from './menu/PortalGateArt';
import type { PortalKind } from './menu/PortalGateArt';

interface Props {
  bootstrap: BootstrapDTO;
  journeyOverview: JourneyOverviewDTO | null;
  busy: boolean;
  recommendChronicles?: boolean;
  animationSpeed?: 'normal' | 'fast' | 'reduced';
  onPlayExpedition: (forceNew?: boolean) => void;
  onPlayChronicle: () => void;
  onPlayGrimoire: () => void;
  onOpenCodex: () => void;
  onOpenSettings: () => void;
  onOpenDevHub: () => void;
  onOpenAccount?: (trigger: HTMLButtonElement) => void;
}

const PORTAL_ORDER: ReadonlyArray<{ id: PortalKind; role: 'left' | 'center' | 'right'; roman: string }> = [
  { id: 'chronicle', role: 'left', roman: 'I' },
  { id: 'expedition', role: 'center', roman: 'II' },
  { id: 'duel', role: 'right', roman: 'III' },
];

export const MainMenu: React.FC<Props> = ({
  bootstrap,
  journeyOverview,
  recommendChronicles = false,
  busy,
  animationSpeed = 'normal',
  onPlayExpedition,
  onPlayChronicle,
  onPlayGrimoire,
  onOpenCodex,
  onOpenSettings,
  onOpenDevHub,
  onOpenAccount,
}) => {
  const { t } = useI18n();
  const rootRef = useRef<HTMLDivElement>(null);
  const [focusedMode, setFocusedMode] = useState<PortalKind | null>(null);
  const [launching, setLaunching] = useState<PortalKind | null>(null);
  const launchLockRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const osReduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const reducedMotion = animationSpeed === 'reduced' || osReduced;
  const transitionMs = reducedMotion ? 0 : animationSpeed === 'fast' ? 140 : 340;

  useEffect(
    () => () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    },
    [],
  );

  // Smooth pointer-driven parallax (zero overhead when Reduced Motion is active)
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const setVars = (px: number, py: number) => {
      el.style.setProperty('--px', px.toFixed(4));
      el.style.setProperty('--py', py.toFixed(4));
    };
    setVars(0, 0);
    if (reducedMotion) return;

    const target = { x: 0, y: 0 };
    const curr = { x: 0, y: 0 };
    let raf = 0;

    const tick = () => {
      curr.x += (target.x - curr.x) * 0.08;
      curr.y += (target.y - curr.y) * 0.08;
      setVars(curr.x, curr.y);
      if (Math.abs(target.x - curr.x) > 0.001 || Math.abs(target.y - curr.y) > 0.001) {
        raf = requestAnimationFrame(tick);
      } else {
        raf = 0;
      }
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const onMove = (ev: PointerEvent) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      target.x = Math.max(-1, Math.min(1, ((ev.clientX - r.left) / r.width) * 2 - 1));
      target.y = Math.max(-1, Math.min(1, ((ev.clientY - r.top) / r.height) * 2 - 1));
      kick();
    };
    const onLeave = () => {
      target.x = 0;
      target.y = 0;
      kick();
    };
    el.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', onLeave, { passive: true });
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [reducedMotion]);

  const launchPortal = useCallback(
    (kind: PortalKind, action: () => void) => {
      if (launchLockRef.current || busy) return;
      if (transitionMs <= 0) {
        action();
        return;
      }
      launchLockRef.current = true;
      setLaunching(kind);
      timersRef.current.push(window.setTimeout(action, transitionMs));
      timersRef.current.push(
        window.setTimeout(() => {
          launchLockRef.current = false;
          setLaunching(null);
        }, transitionMs + 1600),
      );
    },
    [busy, transitionMs],
  );

  const activeExp = journeyOverview?.expedition ?? null;
  const activeChron = journeyOverview?.chronicle ?? null;
  const rec = journeyOverview?.records;
  const bestActs = rec?.best_acts_completed ?? 0;
  const duelsWon = rec?.total_duels_won ?? 0;
  const bossesDefeated = rec?.total_bosses_defeated ?? 0;
  const bestStreak = rec?.best_win_streak ?? 0;
  const chroniclesDone = rec?.chronicles_completed ?? 0;

  const modes: Record<
    PortalKind,
    {
      title: string;
      kicker: string;
      blurb: string;
      testId: string;
      onSelect: () => void;
    }
  > = {
    expedition: {
      title: activeExp ? t('portal.resumeExpedition') : t('portal.expedition'),
      kicker: activeExp ? t('portal.actInProgress', { act: activeExp.act_number }) : t('portal.expeditionTag'),
      blurb: t('portal.expeditionBlurb'),
      testId: 'btn-play-expedition',
      onSelect: () => onPlayExpedition(false),
    },
    chronicle: {
      title: activeChron ? t('portal.resumeChronicle') : t('portal.chronicles'),
      kicker: activeChron ? t('portal.chronicleActive')
        : t('portal.chronicleTag'),
      blurb: t('portal.chronicleBlurb'),
      testId: 'btn-play-chronicle',
      onSelect: onPlayChronicle,
    },
    duel: {
      title: t('portal.duel'),
      kicker: t('portal.duelTag'),
      blurb: t('portal.duelBlurb'),
      testId: 'btn-play-grimoire',
      onSelect: onPlayGrimoire,
    },
  };

  const recordsAria = t('portal.records', { duelsWon, bestActs, bestStreak, bossesDefeated, chroniclesDone });

  const activeAtmosphere = launching ?? focusedMode ?? 'none';

  return (
    <div
      ref={rootRef}
      className="pm-root"
      data-testid="main-menu"
      data-recommend-chronicles={recommendChronicles || undefined}
      data-focus={activeAtmosphere}
      data-launching={launching ?? undefined}
    >
      {/* Environmental depth layers */}
      <div className="pm-sky" aria-hidden="true" />
      <svg
        className="pm-vault-arch"
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMin slice"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <radialGradient id="pm-rose-fade" cx="0.5" cy="0.34" r="0.46">
            <stop offset="0" stopColor="#f0cf7b" stopOpacity="0.24" />
            <stop offset="0.55" stopColor="#5bd6ff" stopOpacity="0.09" />
            <stop offset="1" stopColor="#050711" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g fill="none" stroke="url(#pm-rose-fade)" strokeWidth="1.4">
          <circle cx="800" cy="310" r="240" />
          <circle cx="800" cy="310" r="324" strokeDasharray="4 10" />
          <circle cx="800" cy="310" r="424" strokeOpacity="0.58" />
          <path d="M120 900 V340 C120 120 420 0 800 -60 C1180 0 1480 120 1480 340 V900" strokeWidth="1.8" />
          <path d="M260 900 V360 C260 175 500 72 800 18 C1100 72 1340 175 1340 360 V900" strokeOpacity="0.7" />
          <path d="M800 50 V570 M540 310 H1060 M616 126 L984 494 M984 126 L616 494" strokeOpacity="0.45" />
        </g>
      </svg>
      <div className="pm-aura" aria-hidden="true" />
      <div className="pm-pillars" aria-hidden="true">
        <span className="pm-pillar pm-pillar-l" />
        <span className="pm-pillar pm-pillar-r" />
      </div>
      <div className="pm-floor" aria-hidden="true">
        <div className="pm-floor-mist" />
        <div className="pm-floor-grid" />
        <div className="pm-floor-spill pm-spill-chronicle" />
        <div className="pm-floor-spill pm-spill-expedition" />
        <div className="pm-floor-spill pm-spill-duel" />
      </div>
      <AmbientParticles className="pm-motes" reducedMotion={reducedMotion} />
      <div className="pm-vignette" aria-hidden="true" />

      <div className="pm-chamber">
        {/* Portal title, game utilities and web channels */}
        <header className="pm-header">
          <div className="pm-brand">
            <span className="pm-eyebrow">{t('portal.domains')}</span>
            <h1 className="pm-title">Arcane Poker</h1>
            <span className="pm-rule" aria-hidden="true" />
          </div>

          <nav className="pm-utils menu-secondary-actions" aria-label={t('portal.utilities')} data-testid="menu-secondary-actions">
            <button
              type="button"
              className="pm-util"
              onClick={onOpenCodex}
              data-testid="btn-open-codex"
              title={t('portal.codexHint')}
            >
              <CodexIcon size={14} className="pm-util-icon" />
              <span>{t('portal.codex')}</span>
            </button>
            <button
              type="button"
              className="pm-util"
              onClick={onOpenSettings}
              data-testid="btn-open-settings"
              title={t('portal.settingsHint')}
            >
              <SettingsIcon size={14} className="pm-util-icon" />
              <span>{t('portal.settings')}</span>
            </button>
            {bootstrap.local_tools !== false && <button
              type="button"
              className="pm-util"
              onClick={onOpenDevHub}
              data-testid="btn-open-dev-hub"
              title={t('portal.devHint')}
            >
              <LabChartIcon size={14} className="pm-util-icon" />
              <span>{t('portal.dev')}</span>
            </button>}
            {onOpenAccount && <>
              <span className="pm-util-separator" aria-hidden="true" />
              <button type="button" className="pm-util" onClick={(event) => onOpenAccount(event.currentTarget)}>
                <span>{t('portal.account')}</span>
              </button>
              <a className="pm-util pm-util-feedback" href="/feedback?from=portal" title={t('portal.feedbackHint')}>
                <svg className="pm-util-icon" width="14" height="14" viewBox="0 0 20 20" fill="none"
                  stroke="currentColor" strokeWidth="1.55" strokeLinejoin="round" aria-hidden="true">
                  <path d="M16.5 3.5c-4.2.4-7.8 2.9-9.8 6.8l-1.7 4.7 4.7-1.7c3.9-2 6.4-5.6 6.8-9.8z" fill="currentColor" fillOpacity="0.14" />
                  <path d="M5 15l5.5-5.5" />
                  <line x1="3.5" y1="16.5" x2="13" y2="16.5" opacity="0.65" />
                </svg>
                <span>{t('portal.feedback')}</span>
              </a>
            </>}
          </nav>
        </header>

        {/* Three Gothic Portals in Perspective */}
        <main className="pm-portals" aria-label={t('portal.modes')} data-testid="menu-primary-actions">
          {PORTAL_ORDER.map(({ id, role, roman }) => {
            const mode = modes[id];
            const isHero = id === 'expedition';
            const state = launching ? (launching === id ? 'entering' : 'receding') : 'idle';
            return (
              <div key={id} className={`pm-portal-slot pm-slot-${role}`} data-mode={id} data-state={state}>
                <button
                  type="button"
                  className={`pm-gate pm-gate-${id}${isHero ? ' pm-gate-hero' : ''}`}
                  data-testid={mode.testId}
                  disabled={busy}
                  onClick={(event) => {
                    event.currentTarget.focus({ preventScroll: true });
                    launchPortal(id, mode.onSelect);
                  }}
                  onMouseEnter={() => setFocusedMode(id)}
                  onMouseLeave={() => setFocusedMode((prev) => (prev === id ? null : prev))}
                  onFocus={() => setFocusedMode(id)}
                  onBlur={() => setFocusedMode((prev) => (prev === id ? null : prev))}
                  title={mode.blurb}
                >
                  {id === 'chronicle' && recommendChronicles && (
                    <span className="pm-recommend-clasp" data-testid="chronicles-recommendation">
                      <span className="pm-recommend-gem" aria-hidden="true" />
                      {t('onboarding.startHere')}
                    </span>
                  )}
                  <span className="pm-gate-numeral" aria-hidden="true">
                    {roman}
                  </span>
                  <span className="pm-gate-frame">
                    <PortalGateArt kind={id} uid={`main-${id}`} />
                  </span>
                  <span className="pm-threshold">
                    <span className="pm-threshold-kicker">{mode.kicker}</span>
                    <strong className="pm-threshold-title">
                      <span>{mode.title}</span>
                      {isHero && <ChevronsRightIcon size={16} className="pm-threshold-arrow" />}
                      {id === 'chronicle' && recommendChronicles && (
                        <ChevronsRightIcon size={14} className="pm-recommend-arrow" />
                      )}
                    </strong>
                    <span className="pm-threshold-blurb">{mode.blurb}</span>
                  </span>
                </button>

                {isHero && activeExp && (
                  <button
                    type="button"
                    className="pm-new-exp"
                    data-testid="btn-new-expedition"
                    disabled={busy}
                    onClick={() => onPlayExpedition(true)}
                    title={t('portal.newHint')}
                  >
                    {t('portal.newExpedition')}
                  </button>
                )}
              </div>
            );
          })}
        </main>

        {/* Quiet Floor Inscription: Contextual Prompt + Personal Records */}
        <footer className="pm-footer">
          <div className="pm-whisper" aria-live="polite">
            {bootstrap.web_version ? t('portal.webVersion', { version: bootstrap.web_version }) : t('portal.localVersion', { version: bootstrap.game_version || productVersion })}
          </div>
          {journeyOverview?.records_issue ? (
            <div className="pm-records" role="status">{t('recovery.recordsUnavailable')}</div>
          ) : <div className="pm-records" role="group" aria-label={recordsAria} data-testid="menu-records-strip">
            <span>{t('portal.duelCount', { count: duelsWon })}</span>
            <i aria-hidden="true" />
            <span>{bestActs > 0 ? t('portal.bestAct', { act: bestActs }) : t('portal.noRecord')}</span>
            <i aria-hidden="true" />
            <span>{t('portal.guardiansCount', { count: bossesDefeated })}</span>
            {chroniclesDone > 0 && (
              <>
                <i aria-hidden="true" />
                <span>{t('portal.chronicleCount', { count: chroniclesDone })}</span>
              </>
            )}
          </div>}
        </footer>
      </div>

      <div className="pm-flight-veil" aria-hidden="true" />
    </div>
  );
};
