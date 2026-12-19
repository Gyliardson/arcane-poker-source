import React, { useMemo, useState } from 'react';
import { arcaneAudio } from '../../audio/AudioEngine';
import { useI18n } from '../../i18n';
import type { CardDTO, RulesReferenceDTO } from '../../types/game';
import { CheckIcon, CloseIcon, SparkIcon, SuitPip } from '../ArcaneIcons';
import { PlayingCard } from '../PlayingCard';
import './visualCodex.css';

interface Props {
  reference: RulesReferenceDTO;
}

const RANK_CODES: ReadonlyArray<{ code: string; rank: number; label: string }> = [
  { code: '2', rank: 2, label: '2' },
  { code: '3', rank: 3, label: '3' },
  { code: '4', rank: 4, label: '4' },
  { code: '5', rank: 5, label: '5' },
  { code: '6', rank: 6, label: '6' },
  { code: '7', rank: 7, label: '7' },
  { code: '8', rank: 8, label: '8' },
  { code: '9', rank: 9, label: '9' },
  { code: 'T', rank: 10, label: '10' },
  { code: 'J', rank: 11, label: 'J' },
  { code: 'Q', rank: 12, label: 'Q' },
  { code: 'K', rank: 13, label: 'K' },
  { code: 'A', rank: 14, label: 'A' },
];

const SUIT_SYMBOLS: Record<string, string> = { S: '\u2660', H: '\u2665', D: '\u2666', C: '\u2663' };
const SUITS_LIST: ReadonlyArray<'S' | 'H' | 'D' | 'C'> = ['S', 'H', 'D', 'C'];

function makeCard(code: string): CardDTO {
  const rankChar = code.slice(0, -1);
  const suit = code.slice(-1) as 'S' | 'H' | 'D' | 'C';
  const found = RANK_CODES.find((item) => item.code === rankChar) ?? RANK_CODES[0];
  return {
    id: found.rank * 4 + SUITS_LIST.indexOf(suit),
    rank: found.rank,
    suit,
    code,
    rank_label: found.label,
    suit_symbol: SUIT_SYMBOLS[suit] ?? '',
    label: `${found.label}${SUIT_SYMBOLS[suit] ?? ''}`,
  };
}

function makeCards(codes: string): CardDTO[] {
  return codes.split(' ').map(makeCard);
}

/** Identifies which cards in an evaluated 5-card hand directly form the category vs kickers. */
function formingCardCodes(categoryKey: string, cards: CardDTO[]): Set<string> {
  if (['STRAIGHT', 'FLUSH', 'FULL_HOUSE', 'STRAIGHT_FLUSH', 'ROYAL_FLUSH'].includes(categoryKey)) {
    return new Set(cards.map((c) => c.code));
  }
  const counts = new Map<number, CardDTO[]>();
  for (const c of cards) {
    const group = counts.get(c.rank) ?? [];
    group.push(c);
    counts.set(c.rank, group);
  }
  if (categoryKey === 'HIGH_CARD') {
    const highest = cards.reduce((best, c) => (c.rank > best.rank ? c : best), cards[0]);
    return highest ? new Set([highest.code]) : new Set();
  }
  const forming = new Set<string>();
  for (const group of counts.values()) {
    if (group.length >= 2) {
      group.forEach((c) => forming.add(c.code));
    }
  }
  return forming;
}

type ComparisonId = 'category' | 'kicker' | 'aceLow' | 'twoThree';

interface ComparisonCase {
  id: ComparisonId;
  board?: CardDTO[];
  winCards: CardDTO[];
  winForming: Set<string>;
  loseCards: CardDTO[];
  loseForming: Set<string>;
}

const COMPARISONS: readonly ComparisonCase[] = [
  {
    id: 'category',
    winCards: makeCards('7S 7H 7D AC 4S'),
    winForming: new Set(['7S', '7H', '7D']),
    loseCards: makeCards('KS KD AH QC 9S'),
    loseForming: new Set(['KS', 'KD']),
  },
  {
    id: 'kicker',
    winCards: makeCards('KS KD AH 8C 4S'),
    winForming: new Set(['KS', 'KD', 'AH']),
    loseCards: makeCards('KH KC JD 8D 4C'),
    loseForming: new Set(['KH', 'KC', 'JD']),
  },
  {
    id: 'aceLow',
    winCards: makeCards('6C 5D 4S 3H 2C'),
    winForming: new Set(['6C', '5D', '4S', '3H', '2C']),
    loseCards: makeCards('5S 4H 3D 2S AH'),
    loseForming: new Set(['5S', '4H', '3D', '2S', 'AH']),
  },
  {
    id: 'twoThree',
    board: makeCards('AH 9H 6H 2H KC'),
    winCards: makeCards('KD 8C 4D'),
    winForming: new Set(['KD', '8C']),
    loseCards: makeCards('QH 3S 5C'),
    loseForming: new Set(['QH', '5C']),
  },
];

const DIAGRAM_PRIVATE = makeCards('KD 9D 8C');
const DIAGRAM_PRIVATE_USED = new Set(['KD', '9D']);
const DIAGRAM_BOARD = makeCards('2C 4D KS 3S 7C 9C');
const DIAGRAM_BOARD_USED = new Set(['KS', '7C', '9C']);

export const VisualRulesGuide: React.FC<Props> = ({ reference }) => {
  const { t } = useI18n();
  const [weakestFirst, setWeakestFirst] = useState(true);
  const [activeCmp, setActiveCmp] = useState<ComparisonId>('category');

  const orderedHands = useMemo(() => {
    // reference.hands comes strongest -> weakest (Royal Flush index 0 .. High Card index 9).
    const annotated = reference.hands.map((hand, idx) => ({
      hand,
      strengthRank: idx + 1, // 1 = strongest (Royal Flush), 10 = weakest (High Card)
      strengthLevel: reference.hands.length - idx, // 10 = strongest, 1 = weakest
      forming: formingCardCodes(hand.category_key, hand.best_five),
    }));
    return weakestFirst ? [...annotated].reverse() : annotated;
  }, [reference.hands, weakestFirst]);

  const selectedCmp = COMPARISONS.find((c) => c.id === activeCmp) ?? COMPARISONS[0];

  return (
    <div className="vc-guide">
      {/* 1. Card Ranks & Suits */}
      <section className="codex-rules-block vc-section">
        <div className="vc-split-grid">
          <div className="vc-subcard">
            <h3>{t('onboarding.visualCodex.ranksTitle')}</h3>
            <p className="vc-subcopy">{t('onboarding.visualCodex.ranksHint')}</p>
            <div className="vc-ranks-rail" aria-hidden="true">
              {RANK_CODES.map((item) => (
                <span
                  key={item.code}
                  className={`vc-rank-chip${item.rank === 14 ? ' is-ace' : ''}`}
                >
                  {item.label}
                </span>
              ))}
            </div>
            <div className="vc-rail-legend">
              <span>{t('onboarding.visualCodex.weakest')}</span>
              <span className="vc-rail-arrow" aria-hidden="true" />
              <span>{t('onboarding.visualCodex.strongest')}</span>
            </div>
          </div>

          <div className="vc-subcard">
            <h3>{t('onboarding.visualCodex.suitsTitle')}</h3>
            <div className="vc-suits-grid">
              {SUITS_LIST.map((suit) => (
                <div key={suit} className={`vc-suit-pill${suit === 'H' || suit === 'D' ? ' is-red' : ''}`}>
                  <span className="vc-suit-medallion" aria-hidden="true">
                    <SuitPip suit={suit} size={18} />
                  </span>
                  <span className="vc-suit-name">{t(`game.suit.${suit}`)}</span>
                </div>
              ))}
            </div>
            <p className="vc-suits-note">{t('onboarding.visualCodex.suitsRule')}</p>
          </div>
        </div>
      </section>

      {/* 2. Exact 2+3 Composition Visual Table */}
      <section className="codex-rules-block vc-section">
        <h3>{t('onboarding.visualCodex.rule23Title')}</h3>
        <p className="vc-subcopy">{t('onboarding.visualCodex.rule23Lead')}</p>
        <div className="vc-table-diagram">
          <div className="vc-diagram-group">
            <span className="vc-diagram-label">{t('onboarding.visualCodex.yourHand')}</span>
            <div className="vc-card-row">
              {DIAGRAM_PRIVATE.map((card) => {
                const used = DIAGRAM_PRIVATE_USED.has(card.code);
                return (
                  <PlayingCard
                    key={card.code}
                    card={card}
                    size="sm"
                    winningHighlight={used}
                    subdued={!used}
                    unusedNote={!used}
                  />
                );
              })}
            </div>
          </div>
          <span className="vc-diagram-plus" aria-hidden="true">+</span>
          <div className="vc-diagram-group">
            <span className="vc-diagram-label">{t('onboarding.visualCodex.tableBoard')}</span>
            <div className="vc-card-row">
              {DIAGRAM_BOARD.map((card) => {
                const used = DIAGRAM_BOARD_USED.has(card.code);
                return (
                  <PlayingCard
                    key={card.code}
                    card={card}
                    size="sm"
                    winningHighlight={used}
                    subdued={!used}
                  />
                );
              })}
            </div>
          </div>
        </div>
        <p className="vc-diagram-result">
          <SparkIcon size={13} />
          <span>{t('onboarding.visualCodex.rule23Result')}</span>
        </p>
      </section>

      {/* 3. Authoritative 10 Poker Hands Ladder (real PlayingCard assets) */}
      <section className="codex-rules-block vc-section" data-testid="codex-hand-reference">
        <div className="vc-hands-head">
          <div>
            <h3>{t('onboarding.referenceTitle')}</h3>
            {!weakestFirst && (
              <p className="vc-subcopy">
                {t('onboarding.referenceLead', { wins: reference.chronicles.hands_to_win_match })}
              </p>
            )}
          </div>
          <div className="vc-order-toggle" role="group" aria-label={t('onboarding.referenceTitle')}>
            <button
              type="button"
              className={`codex-filter-pill${weakestFirst ? ' is-active' : ''}`}
              aria-pressed={weakestFirst}
              onClick={() => {
                arcaneAudio.play('ui_click', { volume: 0.55 });
                setWeakestFirst(true);
              }}
            >
              {t('onboarding.visualCodex.orderWeakStrong')}
            </button>
            <button
              type="button"
              className={`codex-filter-pill${!weakestFirst ? ' is-active' : ''}`}
              aria-pressed={!weakestFirst}
              onClick={() => {
                arcaneAudio.play('ui_click', { volume: 0.55 });
                setWeakestFirst(false);
              }}
            >
              {t('onboarding.visualCodex.orderStrongWeak')}
            </button>
          </div>
        </div>

        <p className="vc-subcopy vc-tie-copy">
          {t('onboarding.referenceTie', { limit: reference.chronicles.hand_limit })}
        </p>
        <p className="vc-forming-legend">{t('onboarding.visualCodex.formingNote')}</p>

        <ol className="vc-hands-list">
          {orderedHands.map(({ hand, strengthRank, strengthLevel, forming }) => (
            <li key={hand.category_key} className="vc-hand-row">
              <div className="vc-hand-meta">
                <div className="vc-hand-title-line">
                  <span className="vc-hand-rank tabular-nums">{`#${strengthRank}`}</span>
                  <strong className="vc-hand-name">
                    {t(`game.hand.${hand.category_key.toLowerCase()}`)}
                  </strong>
                </div>
                <p className="vc-hand-desc">{t(`onboarding.hand.${hand.category_key.toLowerCase()}`)}</p>
                <div className="vc-strength-meter" aria-hidden="true">
                  {Array.from({ length: 10 }, (_, idx) => (
                    <span key={idx} className={`vc-strength-pip${idx < strengthLevel ? ' is-lit' : ''}`} />
                  ))}
                </div>
              </div>
              <div className="vc-hand-cards">
                {hand.best_five.map((card) => {
                  const isForming = forming.has(card.code);
                  return (
                    <PlayingCard
                      key={`${hand.category_key}-${card.code}`}
                      card={card}
                      size="sm"
                      winningHighlight={isForming}
                      subdued={!isForming}
                    />
                  );
                })}
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* 4. Interactive Comparison & Tiebreaker Examples */}
      <section className="codex-rules-block vc-section" data-testid="codex-hand-comparisons">
        <h3>{t('onboarding.visualCodex.compareTitle')}</h3>
        <div className="vc-cmp-tabs" role="tablist" aria-label={t('onboarding.visualCodex.compareTitle')}>
          {COMPARISONS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={activeCmp === item.id}
              className={`codex-filter-pill${activeCmp === item.id ? ' is-active' : ''}`}
              onClick={() => {
                arcaneAudio.play('ui_click', { volume: 0.55 });
                setActiveCmp(item.id);
              }}
            >
              {t(`onboarding.visualCodex.cmp.${item.id}.tab`)}
            </button>
          ))}
        </div>

        <div className="vc-cmp-stage" role="tabpanel">
          {selectedCmp.board && (
            <div className="vc-cmp-board">
              <span className="vc-diagram-label">{t('onboarding.visualCodex.sharedBoard')}</span>
              <div className="vc-card-row">
                {selectedCmp.board.map((card) => (
                  <PlayingCard key={card.code} card={card} size="sm" />
                ))}
              </div>
            </div>
          )}

          <div className="vc-cmp-sides">
            <div className="vc-cmp-side is-win">
              <div className="vc-cmp-side-head">
                <span className="vc-outcome-badge is-win">
                  <CheckIcon size={12} />
                  <span>{t('onboarding.visualCodex.winner')}</span>
                </span>
                <strong>{t(`onboarding.visualCodex.cmp.${selectedCmp.id}.winLabel`)}</strong>
              </div>
              <div className="vc-card-row">
                {selectedCmp.winCards.map((card) => (
                  <PlayingCard
                    key={`win-${card.code}`}
                    card={card}
                    size="sm"
                    winningHighlight={selectedCmp.winForming.has(card.code)}
                    subdued={!selectedCmp.winForming.has(card.code)}
                  />
                ))}
              </div>
            </div>

            <div className="vc-cmp-side is-lose">
              <div className="vc-cmp-side-head">
                <span className="vc-outcome-badge is-lose">
                  <CloseIcon size={11} />
                  <span>{t('onboarding.visualCodex.loser')}</span>
                </span>
                <strong>{t(`onboarding.visualCodex.cmp.${selectedCmp.id}.loseLabel`)}</strong>
              </div>
              <div className="vc-card-row">
                {selectedCmp.loseCards.map((card) => (
                  <PlayingCard
                    key={`lose-${card.code}`}
                    card={card}
                    size="sm"
                    subdued={!selectedCmp.loseForming.has(card.code)}
                  />
                ))}
              </div>
            </div>
          </div>

          <p className="vc-cmp-note">{t(`onboarding.visualCodex.cmp.${selectedCmp.id}.note`)}</p>
        </div>
      </section>

      {/* 5. Engine-Verified Combat Economy Cards */}
      <section className="codex-rules-block vc-section">
        <h3>{t('onboarding.visualCodex.economyTitle')}</h3>
        <div className="vc-eco-grid">
          {(['phases', 'arcana', 'focus', 'grimoire'] as const).map((key) => (
            <article key={key} className="vc-eco-card">
              <h4>{t(`onboarding.visualCodex.eco.${key}Title`)}</h4>
              <p>{t(`onboarding.visualCodex.eco.${key}Body`)}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
};
