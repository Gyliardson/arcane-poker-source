import React, { useEffect, useState } from 'react';
import { HUD_SPRITES } from '../assets/pixelAssets';
import { arcaneAudio } from '../audio/AudioEngine';
import type { CardDTO, EnemyPublicDTO, HandEvalDTO, HandResultDTO, MatchViewDTO, PowerCatalogItem } from '../types/game';
import { formatHandEvalDisplay } from '../utils/stepEventFormatters';
import { AlertIcon, CardMiniIcon, ChevronsRightIcon, CrownIcon, CrystalIcon, InfoIcon } from './ArcaneIcons';
import { PlayingCard } from './PlayingCard';
import { PowerSigil } from './PowerSigil';

interface Props {
  match: MatchViewDTO;
  handResult: HandResultDTO;
  enemy: EnemyPublicDTO;
  winningCardIds: Set<number>;
  busy: boolean;
  onNextHand: (reservePower?: string) => void;
  powersMap: Record<string, PowerCatalogItem>;
  onContinueAfterMatch: () => void;
  continueMatchLabel?: string;
}

function renderCardChip(c: CardDTO, keyPrefix: string) {
  const isRed = c.suit === 'H' || c.suit === 'D';
  return (
    <span key={`${keyPrefix}-${c.code}`} className={`recipe-card-token ${isRed ? 'red' : ''}`}>
      {c.label}
    </span>
  );
}

function buildCompositionRecipe(
  handCards: CardDTO[],
  communityCards: CardDTO[],
  evalObj: HandEvalDTO,
) {
  const bestIds = new Set(evalObj.best_five.map((c) => c.id));
  const usedPrivIds = evalObj.used_private_ids
    ? new Set(evalObj.used_private_ids)
    : new Set(handCards.filter((c) => bestIds.has(c.id)).map((c) => c.id));
  const usedCommIds = evalObj.used_community_ids
    ? new Set(evalObj.used_community_ids)
    : new Set(communityCards.filter((c) => bestIds.has(c.id)).map((c) => c.id));

  const usedPriv = handCards.filter((c) => usedPrivIds.has(c.id));
  const usedComm = communityCards.filter((c) => usedCommIds.has(c.id));
  return { usedPriv, usedComm, usedPrivIds, usedCommIds };
}

/**
 * Dramatic Arcane Duel Tribunal — Showdown 2+3 Verdict Overlay (P01.2).
 *
 * Guarantees immediate human comprehension of:
 *  - Exact winning/losing/tied outcome with distinct heraldic tone (Gold Triumph / Obsidian Crimson / Balanced Tie).
 *  - Which 2 private + 3 community cards formed EACH duelist's combination (explicit recipe strip + board markers).
 *  - Official authoritative explanation from the backend evaluator.
 *  - Zero auto-dismiss timers; 100% user-controlled continuation.
 */
export const ShowdownVerdictModal: React.FC<Props> = ({
  match,
  handResult,
  enemy,
  winningCardIds,
  busy,
  onNextHand,
  powersMap,
  onContinueAfterMatch,
  continueMatchLabel,
}) => {
  const isExact23 = handResult.composition_mode === 'exact_2_plus_3';
  const p0Recipe = buildCompositionRecipe(handResult.p0_hand, handResult.community, handResult.p0_eval);
  const p1Recipe = buildCompositionRecipe(handResult.p1_hand, handResult.community, handResult.p1_eval);
  const [selectedReserve, setSelectedReserve] = useState<string | null>(match.grimoire?.confirmed_reserve ?? null);

  useEffect(() => {
    setSelectedReserve(match.grimoire?.confirmed_reserve ?? null);
  }, [handResult.hand_number, match.grimoire?.confirmed_reserve]);

  const grimoire = match.grimoire;
  const adaptableId = grimoire?.formation[3] ?? null;
  const reserveIds = grimoire ? grimoire.formation.slice(4) : [];
  const fixedNames = grimoire
    ? grimoire.formation.slice(0, 3).map((id) => powersMap[id]?.name || id).join(', ')
    : '';
  const selectedReserveName = selectedReserve ? powersMap[selectedReserve]?.name || selectedReserve : null;

  const outcome = match.is_finished
    ? match.winner_is_me
    : handResult.winner === -1 ? null : handResult.winner === 0;
  const outcomeTone = outcome === null ? 'tone-tie' : outcome ? 'tone-victory' : 'tone-defeat';

  const kickerText = match.is_finished
    ? 'Fim do Confronto'
    : `Showdown · Mão #${handResult.hand_number + 1}`;

  const headlineText = match.is_finished
    ? outcome === null
      ? 'Confronto Empatado'
      : outcome ? 'Vitória no Confronto' : 'Derrota no Confronto'
    : handResult.winner === 0
    ? 'Você Venceu a Mão'
    : handResult.winner === 1
    ? `${enemy.name} Venceu a Mão`
    : 'Empate Real — Nenhum Ponto';

  return (
    <div className="modal-backdrop" data-testid="showdown-overlay">
      <div className={`modal-card showdown-modal ${outcomeTone} ${match.is_finished ? 'verdict-final' : 'verdict-hand'} anim-modal-enter`}>
        {/* Heraldic Tribunal Header */}
        <div className="showdown-tribunal-header">
          <img
            src={HUD_SPRITES.laurelLeft}
            width={16}
            height={32}
            alt=""
            aria-hidden="true"
            className="scoreboard-laurel"
          />
          <div className="showdown-title-block">
            <div className="showdown-crest-icon">
              {outcome ? (
                <CrownIcon size={22} />
              ) : match.is_finished && outcome === false ? (
                <AlertIcon size={22} />
              ) : (
                <CardMiniIcon size={22} />
              )}
            </div>
            <div className="showdown-kicker">{kickerText}</div>
            <h2 className="showdown-headline" data-testid="showdown-title">
              {headlineText}
            </h2>
          </div>
          <img
            src={HUD_SPRITES.laurelRight}
            width={16}
            height={32}
            alt=""
            aria-hidden="true"
            className="scoreboard-laurel"
          />
        </div>

        {/* Carved Match Score Strip */}
        <div className="showdown-score-ribbon tabular-nums">
          <span>Você</span>
          <strong className="showdown-score-val">{match.scores.me}</strong>
          <span className="showdown-score-dash">&ndash;</span>
          <strong className="showdown-score-val">{match.scores.opponent}</strong>
          <span>{enemy.name}</span>
        </div>

        {/* Structured Scannable Verdict Breakdown (Rule Seal + Side-by-Side Hands + Decisive Reason + On-Demand Detail) */}
        {match.is_finished && outcome === null && (
          <p className="showdown-explanation-callout">
            O limite de mãos foi atingido antes de um dos lados alcançar {match.hands_to_win_match} vitórias.
          </p>
        )}
        {handResult.comparison_explanation && (() => {
          const rawExpl = handResult.comparison_explanation;
          const strippedReason = rawExpl.replace(/^Regra\s+2\+3\s+—\s+Você\s+\([^)]*(?:\([^)]*\)[^)]*)?\)\s+vs\s+Rival\s+\([^)]*(?:\([^)]*\)[^)]*)?\)\.\s*/i, '').trim() || rawExpl;
          const reasonTag =
            handResult.winner === -1
              ? 'Empate Real'
              : /desempate|kicker/i.test(strippedReason)
              ? 'Desempate'
              : 'Motivo';
          return (
            <div className="showdown-verdict-breakdown" data-testid="showdown-explanation">
              <div className="svb-top-row">
                <span className="svb-rule-seal">
                  {isExact23 ? 'Regra 2+3' : 'Regra Livre'}
                </span>

                <div className="svb-hands-compare">
                  <div className={`svb-hand-chip me ${handResult.winner === 0 ? 'winner' : ''}`}>
                    <span className="svb-who">Você</span>
                    <strong className="svb-eval">{formatHandEvalDisplay(handResult.p0_eval)}</strong>
                    {isExact23 && (
                      <span className="svb-mini-cards">
                        {p0Recipe.usedPriv.map((c) => renderCardChip(c, 'svb0'))}
                      </span>
                    )}
                  </div>

                  <span className="svb-vs" aria-hidden="true">vs</span>

                  <div className={`svb-hand-chip opp ${handResult.winner === 1 ? 'winner' : ''}`}>
                    <span className="svb-who">{enemy.name}</span>
                    <strong className="svb-eval">{formatHandEvalDisplay(handResult.p1_eval)}</strong>
                    {isExact23 && (
                      <span className="svb-mini-cards">
                        {p1Recipe.usedPriv.map((c) => renderCardChip(c, 'svb1'))}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="svb-reason-row">
                <span className={`svb-reason-tag ${handResult.winner === 0 ? 'me' : handResult.winner === 1 ? 'opp' : 'tie'}`}>
                  <InfoIcon size={12} />
                  <span>{reasonTag}</span>
                </span>
                <span className="svb-reason-text">{strippedReason}</span>
                {isExact23 && (
                  <details className="svb-rule-details">
                    <summary>Regra</summary>
                    <p>
                      Na composição obrigatória 2+3, cada duelista usa exatamente 2 cartas privadas e 3 cartas comunitárias;
                      a 3ª carta privada fica fora da pontuação final.
                    </p>
                  </details>
                )}
              </div>
            </div>
          );
        })()}

        {/* Dual Duelist Comparison Chambers */}
        <div className="showdown-versus-grid">
          {/* Player Side */}
          <div
            className={`showdown-side-box side-me ${
              handResult.winner === 0 ? 'winner' : handResult.winner === 1 ? 'runner-up' : 'tied'
            }`}
          >
            <div className="showdown-side-header">
              <span className="showdown-side-who me">Sua Mão</span>
              <strong className="showdown-eval-name">{formatHandEvalDisplay(handResult.p0_eval)}</strong>
              {handResult.winner === 0 && <span className="badge-pill emerald">Vencedora</span>}
            </div>

            <div className="showdown-private-cards">
              {handResult.p0_hand.map((c) => {
                const inBest = p0Recipe.usedPrivIds.has(c.id);
                const isUnused23 = Boolean(handResult.p0_eval.unused_private_ids?.includes(c.id));
                return (
                  <PlayingCard
                    key={c.code}
                    card={c}
                    size="md"
                    unusedNote={isUnused23}
                    winningHighlight={handResult.winner === 0 && inBest}
                    subdued={!inBest}
                  />
                );
              })}
            </div>

            {isExact23 && (
              <div className="showdown-recipe-strip" aria-label="Composição 2+3 da sua mão">
                <span className="recipe-group">
                  <span className="recipe-lbl">2 Priv.</span>
                  {p0Recipe.usedPriv.map((c) => renderCardChip(c, 'p0p'))}
                </span>
                <span className="recipe-plus">+</span>
                <span className="recipe-group">
                  <span className="recipe-lbl">3 Mesa</span>
                  {p0Recipe.usedComm.map((c) => renderCardChip(c, 'p0c'))}
                </span>
              </div>
            )}
          </div>

          {/* Opponent Side */}
          <div
            className={`showdown-side-box side-opp ${
              handResult.winner === 1 ? 'winner' : handResult.winner === 0 ? 'runner-up' : 'tied'
            }`}
          >
            <div className="showdown-side-header">
              <span className="showdown-side-who opp">{enemy.name}</span>
              <strong className="showdown-eval-name">{formatHandEvalDisplay(handResult.p1_eval)}</strong>
              {handResult.winner === 1 && <span className="badge-pill amber">Vencedora</span>}
            </div>

            <div className="showdown-private-cards">
              {handResult.p1_hand.map((c) => {
                const inBest = p1Recipe.usedPrivIds.has(c.id);
                const isUnused23 = Boolean(handResult.p1_eval.unused_private_ids?.includes(c.id));
                return (
                  <PlayingCard
                    key={c.code}
                    card={c}
                    size="md"
                    unusedNote={isUnused23}
                    winningHighlight={handResult.winner === 1 && inBest}
                    subdued={!inBest}
                  />
                );
              })}
            </div>

            {isExact23 && (
              <div className="showdown-recipe-strip" aria-label={`Composição 2+3 de ${enemy.name}`}>
                <span className="recipe-group">
                  <span className="recipe-lbl">2 Priv.</span>
                  {p1Recipe.usedPriv.map((c) => renderCardChip(c, 'p1p'))}
                </span>
                <span className="recipe-plus">+</span>
                <span className="recipe-group">
                  <span className="recipe-lbl">3 Mesa</span>
                  {p1Recipe.usedComm.map((c) => renderCardChip(c, 'p1c'))}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Community Board Felt Arena Strip with Dual-Owner 2+3 Traceability */}
        <div className="showdown-board-block">
          <div className="showdown-board-caption">
            <span>Mesa Comunitária</span>
            {isExact23 && (
              <span className="showdown-legend">
                <span className="legend-dot me" /> Você
                <span className="legend-dot opp" /> {enemy.name}
                <span className="legend-dot both" /> Ambos
              </span>
            )}
          </div>
          <div className="showdown-board-strip">
            {handResult.community.map((c) => {
              const usedByMe = p0Recipe.usedCommIds.has(c.id);
              const usedByOpp = p1Recipe.usedCommIds.has(c.id);
              const ownerTag: 'me' | 'opp' | 'both' | null =
                usedByMe && usedByOpp ? 'both' : usedByMe ? 'me' : usedByOpp ? 'opp' : null;
              const isWinCard = winningCardIds.has(c.id);
              return (
                <PlayingCard
                  key={c.code}
                  card={c}
                  size="sm"
                  winningHighlight={isWinCard}
                  subdued={!usedByMe && !usedByOpp}
                  showdownOwnerTag={isExact23 ? ownerTag : null}
                />
              );
            })}
          </div>
        </div>

        {/* User-Controlled Continuation & Always-Visible Grimoire Adaptation */}
        {grimoire && !match.is_finished && adaptableId && (
          <section
            className="pixel-panel-inset grimoire-adaptation-panel"
            data-testid="grimoire-adaptation-panel"
            aria-label="Adaptação do Grimório"
          >
            <div className="grimoire-adapt-header">
              <div className="grimoire-adapt-title-wrap">
                <strong className="grimoire-adapt-title">Adaptação para a Próxima Mão</strong>
                <span className="grimoire-adapt-fixed" title={`Poderes fixos bloqueados: ${fixedNames}`}>
                  Fixos bloqueados: {fixedNames}
                </span>
              </div>
              <span className={`badge-pill ${grimoire.confirmed ? 'emerald' : grimoire.can_swap ? 'amber' : ''}`}>
                {grimoire.confirmed
                  ? 'Formação confirmada'
                  : grimoire.can_swap
                  ? 'Troca gratuita e opcional'
                  : `Troca bloqueada até a mão ${grimoire.next_swap_hand}`}
              </span>
            </div>

            <div className="grimoire-adapt-options" role="radiogroup" aria-label="Escolher poder adaptável para a próxima mão">
              {(() => {
                const adaptSpec = powersMap[adaptableId];
                const isKeepSelected = selectedReserve === null;
                return (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isKeepSelected}
                    className={`grimoire-adapt-card keep ${isKeepSelected ? 'selected' : ''}`}
                    disabled={busy || grimoire.confirmed}
                    onClick={() => {
                      arcaneAudio.play('ui_select', { volume: 0.65 });
                      setSelectedReserve(null);
                    }}
                    data-testid="adapt-keep-current"
                  >
                    <PowerSigil powerId={adaptableId} size={32} />
                    <div className="grimoire-adapt-card-info">
                      <span className="grimoire-adapt-role">Adaptável Atual · Manter</span>
                      <strong className="grimoire-adapt-name">{adaptSpec?.name || adaptableId}</strong>
                    </div>
                    {adaptSpec && (
                      <span className="cost-crystal" title="Custo base de Arcana">
                        <CrystalIcon size={12} filled />
                        <span className="tabular-nums">{adaptSpec.base_cost}</span>
                      </span>
                    )}
                  </button>
                );
              })()}

              {reserveIds.map((id, idx) => {
                const resSpec = powersMap[id];
                const isSelected = selectedReserve === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={`grimoire-adapt-card reserve ${isSelected ? 'selected' : ''}`}
                    disabled={busy || !grimoire.can_swap}
                    onClick={() => {
                      arcaneAudio.play(isSelected ? 'ui_cancel' : 'grimoire_swap', { volume: 0.78 });
                      setSelectedReserve((prev) => (prev === id ? null : id));
                    }}
                    data-testid={`adapt-reserve-${id}`}
                    title={resSpec?.summary}
                  >
                    <PowerSigil powerId={id} size={32} />
                    <div className="grimoire-adapt-card-info">
                      <span className="grimoire-adapt-role">Reserva {idx + 1} · Substituir</span>
                      <strong className="grimoire-adapt-name">{resSpec?.name || id}</strong>
                    </div>
                    {resSpec && (
                      <span className="cost-crystal" title="Custo base de Arcana">
                        <CrystalIcon size={12} filled />
                        <span className="tabular-nums">{resSpec.base_cost}</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        )}
        <div className="showdown-footer-cta">
          {match.is_finished ? (
            <button
              type="button"
              className="btn btn-primary btn-lg"
              disabled={busy}
              onClick={() => {
                arcaneAudio.play('ui_select', { volume: 0.78 });
                onContinueAfterMatch();
              }}
              data-testid="btn-continue-after-match"
            >
              <span>
                {continueMatchLabel
                  ? continueMatchLabel
                  : match.winner_is_me
                  ? enemy.is_boss
                    ? 'Celebrar Vitória da Run'
                    : 'Avançar para Recompensa'
                  : 'Continuar Jornada'}
              </span>
              <ChevronsRightIcon size={16} />
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-lg"
              disabled={busy}
              onClick={() => {
                arcaneAudio.play(selectedReserve ? 'grimoire_swap' : 'ui_select', { volume: 0.78 });
                onNextHand((grimoire ? selectedReserve : undefined) ?? undefined);
              }}
              data-testid="btn-next-hand"
            >
              <span>{selectedReserveName ? `Trocar por ${selectedReserveName} e Próxima Mão` : 'Próxima Mão'}</span>
              <ChevronsRightIcon size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
