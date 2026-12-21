import { useI18n } from '../i18n';
import React from 'react';
import { CARD_ASSETS } from '../assets/pixelAssets';
import type { CardDTO } from '../types/game';
import { AnchorIcon, EyeIcon, FocusReticleIcon, ShieldIcon } from './ArcaneIcons';
import { SealedCardOverlay } from './SealedCardOverlay';

export type CardAnimState =
  | 'deal'
  | 'deal-opp'
  | 'reveal'
  | 'flip'
  | 'sealed-unseal'
  | 'alter'
  | 'ward'
  | 'transmute'
  | 'rewrite'
  | 'echo'
  | 'spy-scan'
  | 'disorient'
  | 'ward-shield'
  | 'ward-anchor'
  | 'block-deflect'
  | 'predict-hit'
  | 'mark'
  | 'dispel'
  | 'transpose'
  | 'pact'
  | null;

interface Props {
  card: CardDTO | null;
  faceDown?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  shielded?: boolean;
  anchored?: boolean;
  marked?: boolean;
  sealed?: boolean;
  /** True on the phase immediately preceding unseal (subtle golden-seam anticipation). */
  sealedImminent?: boolean;
  /** Owner context for sealed styling differentiation. */
  sealedOwnerSide?: 'player' | 'opponent';
  /** Subtle, transient golden resonance during the phase the sealed card unsealed (no permanent badge clutter). */
  sealedJustOpened?: boolean;
  unusedNote?: boolean;
  revealedBadge?: boolean;
  spiedByOpponent?: boolean;
  underThreat?: boolean;
  recentEventTag?: string | null;
  winningHighlight?: boolean;
  /** Showdown board ownership indicator ('me' | 'opp' | 'both') for clear 2+3 tracing. */
  showdownOwnerTag?: 'me' | 'opp' | 'both' | null;
  selectable?: boolean;
  subdued?: boolean;
  targetHint?: string;
  animState?: CardAnimState;
  animDelayMs?: number;
  dealOffsetPx?: number;
  onClick?: () => void;
  testId?: string;
  instructionHighlight?: boolean;
  instructionDescription?: string;
}

const COMPACT_MQ = '(max-height: 780px) and (min-width: 1020px)';

const ANIM_CLASS_MAP: Record<Exclude<CardAnimState, null>, string> = {
  deal: 'anim-deal',
  'deal-opp': 'anim-deal-opp',
  reveal: 'anim-reveal',
  flip: 'anim-flip-reveal',
  'sealed-unseal': 'anim-sealed-unseal',
  alter: 'anim-magic-alter',
  ward: 'anim-ward-snap',
  transmute: 'anim-fx-transmute',
  rewrite: 'anim-fx-rewrite',
  echo: 'anim-fx-echo',
  'spy-scan': 'anim-fx-spy-scan',
  disorient: 'anim-fx-disorient',
  'ward-shield': 'anim-fx-ward-shield',
  'ward-anchor': 'anim-fx-ward-anchor',
  'block-deflect': 'anim-fx-block-deflect',
  'predict-hit': 'anim-fx-predict-hit',
  mark: 'anim-fx-mark',
  dispel: 'anim-fx-dispel',
  transpose: 'anim-fx-transpose',
  pact: 'anim-fx-pact',
};

export const PlayingCard: React.FC<Props> = ({
  card,
  faceDown = false,
  size = 'md',
  shielded = false,
  anchored = false,
  marked = false,
  sealed = false,
  sealedImminent = false,
  sealedOwnerSide = 'player',
  sealedJustOpened = false,
  unusedNote = false,
  revealedBadge = false,
  spiedByOpponent = false,
  underThreat = false,
  recentEventTag = null,
  winningHighlight = false,
  showdownOwnerTag = null,
  selectable = false,
  subdued = false,
  targetHint,
  animState = null,
  animDelayMs = 0,
  dealOffsetPx,
  onClick,
  testId,
  instructionHighlight,
  instructionDescription,
}) => {
  const { t } = useI18n();
  const statusId = React.useId();
  const statuses = [
    shielded && t('card.shield'),
    anchored && t('card.anchor'),
    revealedBadge && t('card.revealed'),
    spiedByOpponent && t('card.seen'),
    marked && t('card.mark'),
    underThreat && t('card.threat'),
  ].filter(Boolean);
  const showBack = faceDown || card === null;
  const isRed = card !== null && (card.suit === 'H' || card.suit === 'D');

  const animClass = animState ? ANIM_CLASS_MAP[animState] : '';

  const classes = [
    'playing-card',
    size === 'lg' ? 'lg' : size === 'sm' ? 'sm' : size === 'xs' ? 'xs' : '',
    shielded ? 'shielded' : '',
    anchored ? 'anchored' : '',
    sealed && showBack ? 'sealed-card' : '',
    sealed && showBack && sealedImminent ? 'sealed-imminent' : '',
    !sealed && sealedJustOpened && !showBack ? 'sealed-newly-opened' : '',
    underThreat ? 'under-threat' : '',
    winningHighlight ? 'winning-highlight' : '',
    selectable ? 'selectable' : '',
    subdued ? 'subdued' : '',
    animClass,
  ]
    .filter(Boolean)
    .join(' ');

  const courtSrc = card ? CARD_ASSETS.court[card.rank_label] : undefined;
  const courtSmSrc = card ? CARD_ASSETS.courtSm[card.rank_label] : undefined;

  const customStyle: React.CSSProperties & { '--deal-dx'?: string } = {};
  if (animDelayMs > 0) {
    customStyle.animationDelay = `${animDelayMs}ms`;
  }
  if (dealOffsetPx !== undefined) {
    customStyle['--deal-dx'] = `${dealOffsetPx}px`;
  }

  const renderBackSprite = (cls: string) => {
    if (size === 'lg') {
      return (
        <picture>
          <source media={COMPACT_MQ} srcSet={CARD_ASSETS.back} />
          <img src={CARD_ASSETS.backLg} alt="" aria-hidden="true" className={cls} draggable={false} />
        </picture>
      );
    }
    if (size === 'md') {
      return (
        <picture>
          <source media={COMPACT_MQ} srcSet={CARD_ASSETS.backCompact} />
          <img src={CARD_ASSETS.back} alt="" aria-hidden="true" className={cls} draggable={false} />
        </picture>
      );
    }
    return <img src={CARD_ASSETS.back} alt="" aria-hidden="true" className={cls} draggable={false} />;
  };

  return (
    <div
      className={classes}
      style={customStyle}
      onClick={selectable ? onClick : undefined}
      role={selectable ? 'button' : undefined}
      tabIndex={selectable ? 0 : undefined}
      onKeyDown={
        selectable
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
      data-testid={testId}
      data-instruction-highlight={instructionHighlight || undefined}
      aria-describedby={[instructionDescription, statuses.length ? statusId : null].filter(Boolean).join(' ') || undefined}
      data-vfx-anchor={testId}
      aria-label={
        sealed && showBack
          ? t('card.sealedAria')
          : showBack
          ? t('card.hidden')
          : t('card.face', { rank: card.rank > 10 ? t('card.rank.' + card.rank) : card.rank_label, suit: t('game.suit.' + card.suit) })
      }
    >
      {sealed && showBack && (
        <span
          className={`card-badge-tag sealed ${sealedImminent ? 'imminent' : ''}`}
          title={
            sealedImminent
              ? t('card.sealSoon')
              : t('card.sealHidden')
          }
        >
          <span className="sealed-clasp-gem" aria-hidden="true" />
          <span>{t('card.sealed')}</span>
        </span>
      )}
      {statuses.length > 0 && <span id={statusId} className="sr-only-inline">{statuses.join(', ')}</span>}
      {(shielded || anchored) && (
        <span className={`card-badge-tag card-heraldic-corner ${shielded ? 'shield' : 'anchor'}`}
          title={t(shielded ? 'card.shieldHint' : 'card.anchorHint')} aria-hidden="true">
          {shielded ? <ShieldIcon size={11} /> : <AnchorIcon size={11} />}
        </span>
      )}
      {!underThreat && (revealedBadge || spiedByOpponent || marked) && (
        <span className="card-status-footer" aria-hidden="true">
          {spiedByOpponent && (
            <span className="card-badge-tag spied" title={t('card.seenHint')}>
              <EyeIcon size={10} /> <span>{t('card.seen')}</span>
            </span>
          )}
          {revealedBadge && (
            <span className="card-badge-tag revealed" title={t('card.known')}>
              <EyeIcon size={10} /> <span>{t('card.revealed')}</span>
            </span>
          )}
          {marked && (
            <span className="card-badge-tag destiny-mark" title={t('card.markHint')}>
              <FocusReticleIcon size={10} /> <span>{t('card.mark')}</span>
            </span>
          )}
        </span>
      )}
      {underThreat && (
        <span className="card-badge-tag threat" title={t('card.threatHint')}>
          <span>{t('card.threat')}</span>
        </span>
      )}
      {recentEventTag && !underThreat && !(selectable && targetHint) && (
        <span className="card-event-tag" aria-hidden="true">
          {t(recentEventTag, {}, recentEventTag)}
        </span>
      )}
      {unusedNote && !recentEventTag && !underThreat && (
        <span className="card-unused-tag" title={t('card.unusedHint')}>
          {t('card.unused')}
        </span>
      )}
      {showdownOwnerTag && !unusedNote && !recentEventTag && (
        <span
          className={`card-owner-pip owner-${showdownOwnerTag}`}
          title={
            showdownOwnerTag === 'both'
              ? t('card.usedBoth')
              : showdownOwnerTag === 'me'
              ? t('card.usedMine')
              : t('card.usedRival')
          }
        >
          {showdownOwnerTag === 'both' ? t('card.both') : showdownOwnerTag === 'me' ? t('card.you') : t('card.rival')}
        </span>
      )}

      {showBack ? (
        <div className="card-back">
          {renderBackSprite('card-sprite-layer')}
          {sealed && (
            <SealedCardOverlay
              ownerSide={sealedOwnerSide}
              imminent={sealedImminent}
              compact={size === 'sm' || size === 'xs'}
            />
          )}
          {animState === 'spy-scan' && <div className="card-scan-sweep" aria-hidden="true" />}
        </div>
      ) : (
        <div
          className="card-flip-inner"
          style={animDelayMs > 0 ? { animationDelay: `${animDelayMs}ms` } : undefined}
        >
          {/* Back side visible during mid-air 3D flip reveal (includes sealed binding during unseal!) */}
          <div className="card-face-back-flip" aria-hidden="true">
            {renderBackSprite('card-sprite-layer')}
            {animState === 'sealed-unseal' && (
              <SealedCardOverlay ownerSide="player" imminent compact={size === 'sm' || size === 'xs'} />
            )}
          </div>

          <div className={`card-face ${isRed ? 'red' : ''}`}>
            <div className="card-face-rim" aria-hidden="true" />
            {animState === 'spy-scan' && <div className="card-scan-sweep" aria-hidden="true" />}
            {animState === 'sealed-unseal' && <div className="card-unseal-flash" aria-hidden="true" />}

            <div className="card-corner">
              <span className="rk">{card.rank_label}</span>
              {size !== 'xs' && (
                <img
                  src={size === 'sm' ? CARD_ASSETS.suitXs[card.suit] : CARD_ASSETS.suitSm[card.suit]}
                  alt=""
                  aria-hidden="true"
                  className="card-corner-suit"
                  draggable={false}
                />
              )}
            </div>

            {courtSrc && courtSmSrc && (
              size === 'sm' || size === 'xs' ? (
                <img
                  src={courtSmSrc}
                  alt=""
                  aria-hidden="true"
                  className="card-court-watermark"
                  draggable={false}
                />
              ) : size === 'md' ? (
                <picture>
                  <source media={COMPACT_MQ} srcSet={courtSmSrc} />
                  <img
                    src={courtSrc}
                    alt=""
                    aria-hidden="true"
                    className="card-court-watermark"
                    draggable={false}
                  />
                </picture>
              ) : (
                <img
                  src={courtSrc}
                  alt=""
                  aria-hidden="true"
                  className="card-court-watermark"
                  draggable={false}
                />
              )
            )}

            <div className="card-center-suit">
              {size === 'xs' ? (
                <img src={CARD_ASSETS.suitSm[card.suit]} alt="" aria-hidden="true" draggable={false} />
              ) : size === 'sm' ? (
                <img src={CARD_ASSETS.suitMd[card.suit]} alt="" aria-hidden="true" draggable={false} />
              ) : size === 'md' ? (
                <picture>
                  <source media={COMPACT_MQ} srcSet={CARD_ASSETS.suitMd[card.suit]} />
                  <img src={CARD_ASSETS.suit[card.suit]} alt="" aria-hidden="true" draggable={false} />
                </picture>
              ) : (
                <img src={CARD_ASSETS.suit[card.suit]} alt="" aria-hidden="true" draggable={false} />
              )}
            </div>
          </div>
        </div>
      )}

      {selectable && targetHint && <span className="card-target-hint">{targetHint}</span>}
    </div>
  );
};
