import React from 'react';
import { CARD_ASSETS } from '../assets/pixelAssets';
import type { CardDTO } from '../types/game';
import { AnchorIcon, EyeIcon, ShieldIcon } from './ArcaneIcons';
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
  size?: 'sm' | 'md' | 'lg';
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
}) => {
  const showBack = faceDown || card === null;
  const isRed = card !== null && (card.suit === 'H' || card.suit === 'D');

  const animClass = animState ? ANIM_CLASS_MAP[animState] : '';

  const classes = [
    'playing-card',
    size === 'lg' ? 'lg' : size === 'sm' ? 'sm' : '',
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
      data-vfx-anchor={testId}
      aria-label={
        sealed && showBack
          ? 'Carta Selada (desconhecida até a abertura)'
          : showBack
          ? 'Carta oculta'
          : `Carta ${card.label}`
      }
    >
      {sealed && showBack && (
        <span
          className={`card-badge-tag sealed ${sealedImminent ? 'imminent' : ''}`}
          title={
            sealedImminent
              ? 'Carta Selada: abre privadamente na próxima fase (Convergência)'
              : 'Carta Selada: oculta para ambos até a fase de abertura'
          }
        >
          <span className="sealed-clasp-gem" aria-hidden="true" />
          <span>Selada</span>
        </span>
      )}
      {shielded && (
        <span className="card-badge-tag shield" title="Protegida por Escudo Arcano">
          <ShieldIcon size={10} />
          <span>Escudo</span>
        </span>
      )}
      {anchored && (
        <span className="card-badge-tag anchor" title="Fixada por Âncora">
          <AnchorIcon size={10} />
          <span>Âncora</span>
        </span>
      )}
      {!shielded && !anchored && revealedBadge && !marked && (
        <span className="card-badge-tag revealed" title="Face conhecida">
          <EyeIcon size={10} />
          <span>Revelada</span>
        </span>
      )}
      {spiedByOpponent && (
        <span className="card-badge-tag spied" title="Sua carta privada é conhecida pelo adversário">
          <EyeIcon size={10} />
          <span>Vista</span>
        </span>
      )}
      {marked && <span className="card-badge-tag destiny-mark" title="A próxima troca deste lugar revela a face ao conjurador">
        <EyeIcon size={10} /> <span>Marca</span>
      </span>}
      {underThreat && (
        <span className="card-badge-tag threat" title="Carta sob ameaça na Janela de Reação">
          <span>Sob Ameaça</span>
        </span>
      )}
      {recentEventTag && !underThreat && (
        <span className="card-event-tag" aria-hidden="true">
          {recentEventTag}
        </span>
      )}
      {unusedNote && !recentEventTag && !underThreat && (
        <span className="card-unused-tag" title="Carta privada fora da melhor combinação 2+3">
          Fora 2+3
        </span>
      )}
      {showdownOwnerTag && !unusedNote && !recentEventTag && (
        <span
          className={`card-owner-pip owner-${showdownOwnerTag}`}
          title={
            showdownOwnerTag === 'both'
              ? 'Usada nas duas combinações 2+3'
              : showdownOwnerTag === 'me'
              ? 'Usada na sua combinação 2+3'
              : 'Usada na combinação 2+3 do rival'
          }
        >
          {showdownOwnerTag === 'both' ? 'Ambos' : showdownOwnerTag === 'me' ? 'Você' : 'Rival'}
        </span>
      )}

      {showBack ? (
        <div className="card-back">
          {renderBackSprite('card-sprite-layer')}
          {sealed && (
            <SealedCardOverlay
              ownerSide={sealedOwnerSide}
              imminent={sealedImminent}
              compact={size === 'sm'}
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
              <SealedCardOverlay ownerSide="player" imminent compact={size === 'sm'} />
            )}
          </div>

          <div className={`card-face ${isRed ? 'red' : ''}`}>
            <div className="card-face-rim" aria-hidden="true" />
            {animState === 'spy-scan' && <div className="card-scan-sweep" aria-hidden="true" />}
            {animState === 'sealed-unseal' && <div className="card-unseal-flash" aria-hidden="true" />}

            <div className="card-corner">
              <span className="rk">{card.rank_label}</span>
              <img
                src={size === 'sm' ? CARD_ASSETS.suitXs[card.suit] : CARD_ASSETS.suitSm[card.suit]}
                alt=""
                aria-hidden="true"
                className="card-corner-suit"
                draggable={false}
              />
            </div>

            {courtSrc && courtSmSrc && (
              size === 'sm' ? (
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
              {size === 'sm' ? (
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
