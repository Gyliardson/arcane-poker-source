import React from 'react';
import { HUD_SPRITES } from '../../assets/pixelAssets';
import type { JourneyRewardOffer, JourneySessionPayloadDTO, PowerCatalogItem } from '../../types/game';
import { localizeArcaneLabel } from '../../utils/arcaneText';
import {
  ChevronsRightIcon,
  CrystalIcon,
  FragmentShardIcon,
  HeartIcon,
  RerollIcon,
  SparkIcon,
  UpgradeStarIcon,
} from '../ArcaneIcons';
import { ArtifactSigil } from '../ArtifactSigil';
import { PowerSigil } from '../PowerSigil';

const CATEGORY_PILL: Record<string, string> = {
  information: 'cyan',
  protection: 'emerald',
  interference: 'purple',
  manipulation: 'gold',
};

function resolveRewardBadgeClass(
  offer: JourneyRewardOffer,
  powersMap: Record<string, PowerCatalogItem>,
): string {
  if (offer.axis === 'power' && typeof offer.payload.power_id === 'string') {
    const cat = powersMap[offer.payload.power_id]?.category;
    return (cat && CATEGORY_PILL[cat]) || 'gold';
  }
  if (offer.axis === 'upgrade') return 'cyan';
  if (offer.axis === 'artifact') return 'gold';
  if (offer.axis === 'fragments') return 'emerald';
  return 'gold';
}

interface Props {
  session: JourneySessionPayloadDTO;
  powersMap: Record<string, PowerCatalogItem>;
  busy: boolean;
  onClaim: (offerId: string, branchUpgradeId?: string) => void;
  onReroll: () => void;
  onSkip: () => void;
}

export const JourneyRewardScreen: React.FC<Props> = ({
  session,
  powersMap,
  busy,
  onClaim,
  onReroll,
  onSkip,
}) => {
  const reward = session.reward!;
  const summary = session.last_duel_summary;
  const isRelicChamber =
    session.current_node?.kind === 'relic' ||
    reward.source_node_id.includes('relic') ||
    !summary ||
    summary.node_id !== reward.source_node_id;

  const renderVisual = (offer: JourneyRewardOffer) => {
    if (offer.axis === 'power' && typeof offer.payload.power_id === 'string') {
      return <PowerSigil powerId={offer.payload.power_id} size={48} />;
    }
    if (offer.axis === 'artifact' && typeof offer.payload.artifact_id === 'string') {
      return <ArtifactSigil artifactId={offer.payload.artifact_id} size={36} />;
    }
    if (offer.axis === 'upgrade') {
      if (offer.payload.upgrade_kind === 'power' && typeof offer.payload.power_id === 'string') {
        return <PowerSigil powerId={offer.payload.power_id} size={48} />;
      }
      return <UpgradeStarIcon size={32} />;
    }
    if (Number(offer.payload.heal_lives || 0) > 0) {
      return <HeartIcon size={30} filled />;
    }
    return <FragmentShardIcon size={32} />;
  };

  return (
    <div className="journey-stage-screen" data-testid="journey-reward-screen">
      <div className="sanctuary-chamber-shell reward-vault-shell anim-stage-enter">
        <div className="arena-brass-frame" aria-hidden="true" />

        <header className="chamber-hero-header">
          <div className="reward-laurel-title">
            <img src={HUD_SPRITES.laurelLeft} width={16} height={32} alt="" aria-hidden="true" className="pixel-art" />
            <div>
              <div className="journey-eyebrow">
                <SparkIcon size={14} />
                <span>
                  {isRelicChamber
                    ? 'Relicário Descoberto · Artefatos Passivos'
                    : reward.is_recovery
                    ? 'Vigília de Recuperação'
                    : 'Espólio do Confronto'}
                </span>
              </div>
              <h1 className="journey-title">
                {isRelicChamber
                  ? 'Escolha uma Relíquia do Relicário'
                  : summary?.won
                  ? `Vitória sobre ${summary.enemy_name}`
                  : `Derrota frente a ${summary?.enemy_name || 'Rival'}`}
              </h1>
              {!isRelicChamber && summary && (
                <div className="reward-payout-strip tabular-nums">
                  <span className="rps-chip">Placar {summary.scores[0]}&ndash;{summary.scores[1]}</span>
                  <span className="rps-chip gold">
                    <FragmentShardIcon size={12} /> +{summary.payout.total_fragments} Fragmentos
                  </span>
                  {summary.payout.amulet_bonus > 0 && (
                    <span className="rps-chip emerald">Amuleto +{summary.payout.amulet_bonus}</span>
                  )}
                  {summary.wager?.wager_id && (
                    <span className={`rps-chip ${summary.wager.won ? 'emerald' : 'crimson'}`}>
                      Contrato {summary.wager.name}: {summary.wager.won ? `+${summary.wager.payout_fragments}` : `${summary.wager.net_fragments}`} Frag.
                    </span>
                  )}
                </div>
              )}
            </div>
            <img src={HUD_SPRITES.laurelRight} width={16} height={32} alt="" aria-hidden="true" className="pixel-art" />
          </div>

          <div className="journey-header-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy || !reward.can_reroll}
              onClick={onReroll}
              data-testid="btn-reward-reroll"
            >
              <RerollIcon size={14} />
              <span>
                {reward.next_reroll_cost === null
                  ? `Reroll Esgotado (${reward.rerolls_used}/${reward.max_rerolls})`
                  : reward.next_reroll_cost === 0
                  ? `Reroll Grátis (${reward.max_rerolls - reward.rerolls_used} rest.)`
                  : `Reroll (${reward.next_reroll_cost} Frag.)`}
              </span>
            </button>

            <button
              type="button"
              className="btn btn-ghost"
              disabled={busy}
              onClick={onSkip}
              data-testid="btn-reward-skip"
            >
              <span>Pular (+{reward.skip_fragments} Frag.)</span>
              <ChevronsRightIcon size={14} />
            </button>
          </div>
        </header>

        <div className="journey-offer-grid two-by-two reward-pedestals-grid">
          {reward.offers.map((offer, idx) => {
            const hasBranches = Boolean(offer.branches && offer.branches.length > 1);
            const linkedPower = typeof offer.payload.power_id === 'string' ? powersMap[offer.payload.power_id] : null;
            return (
              <div
                key={offer.offer_id}
                className={`reward-pedestal-card axis-${offer.axis} anim-stagger-${idx + 1}`}
                data-testid={`reward-offer-${offer.axis}`}
              >
                <div className="rpc-body">
                  <div className={`rpc-medallion-altar axis-${offer.axis}`}>
                    {renderVisual(offer)}
                  </div>
                  <div className="rpc-info">
                    <div className="rpc-badge-row">
                      <span className={`badge-pill ${resolveRewardBadgeClass(offer, powersMap)}`}>
                        {localizeArcaneLabel(offer.subtitle)}
                      </span>
                      {linkedPower && offer.axis === 'power' && (
                        <span className="cost-crystal" title="Custo base de Arcana">
                          <CrystalIcon size={11} filled />
                          <span className="tabular-nums">{linkedPower.base_cost}</span>
                        </span>
                      )}
                    </div>
                    <h2 className="rpc-title">{offer.title}</h2>
                    <p className="rpc-desc">{offer.detail}</p>
                  </div>
                </div>

                {hasBranches && offer.branches ? (
                  <div className="journey-branch-buttons">
                    {offer.branches.map((br) => (
                      <button
                        key={br.upgrade_id}
                        type="button"
                        className="btn btn-arcane btn-sm"
                        disabled={busy}
                        onClick={() => onClaim(offer.offer_id, br.upgrade_id)}
                        data-testid={`btn-claim-branch-${br.upgrade_id}`}
                      >
                        <strong>{br.name}</strong>
                        <span className="jbb-sub">{br.summary}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary rpc-cta"
                    disabled={busy}
                    onClick={() => onClaim(offer.offer_id)}
                    data-testid={`btn-claim-reward-${offer.axis}`}
                  >
                    <span>Consagrar Recompensa</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
