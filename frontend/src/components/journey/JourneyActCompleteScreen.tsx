import React from 'react';
import { HUD_SPRITES } from '../../assets/pixelAssets';
import type { JourneyArtifactSpec, JourneySessionPayloadDTO, PowerCatalogItem } from '../../types/game';
import { CrownIcon, FlagIcon, FragmentShardIcon, PlayIcon, UpgradeStarIcon } from '../ArcaneIcons';
import { ArtifactSigil } from '../ArtifactSigil';
import { PowerSigil } from '../PowerSigil';

interface Props {
  session: JourneySessionPayloadDTO;
  powersMap: Record<string, PowerCatalogItem>;
  artifactsMap: Record<string, JourneyArtifactSpec>;
  busy: boolean;
  onAdvanceAct: () => void;
  onConcludeVoluntarily: () => void;
}

export const JourneyActCompleteScreen: React.FC<Props> = ({
  session,
  powersMap,
  artifactsMap,
  busy,
  onAdvanceAct,
  onConcludeVoluntarily,
}) => {
  const build = session.build!;
  const actNum = session.act_number ?? 1;
  const actMap = session.act_map;
  const bossSummary = session.last_duel_summary;
  const passage = session.chronicle_passage;

  return (
    <div className="journey-stage-screen" data-testid="journey-act-complete-screen">
      <div className="sanctuary-chamber-shell ceremony-chamber-shell act-complete-chamber anim-stage-enter">
        <div className="arena-brass-frame" aria-hidden="true" />

        <header className="ceremony-banner-hero">
          <img src={HUD_SPRITES.laurelLeft} width={16} height={32} alt="" aria-hidden="true" className="pixel-art" />
          <div className="ceremony-banner-copy">
            <div className="journey-eyebrow">
              <CrownIcon size={15} />
              <span>Guardião do Ato {actMap?.act_roman || actNum} Derrotado</span>
            </div>
            <h1 className="journey-title">Selo Rompido: {actMap?.domain_name}</h1>
            {bossSummary && (
              <p className="journey-subtitle tabular-nums">
                Vitória sobre <strong>{bossSummary.enemy_name}</strong> ({bossSummary.scores[0]}&ndash;{bossSummary.scores[1]})
              </p>
            )}
          </div>
          <img src={HUD_SPRITES.laurelRight} width={16} height={32} alt="" aria-hidden="true" className="pixel-art" />
        </header>

        <div className="ceremony-kpi-strip tabular-nums anim-stagger-1">
          <div className="ceremony-kpi-tile">
            <span>Atos Concluídos</span>
            <strong>{session.acts_completed ?? actNum}</strong>
          </div>
          <div className="ceremony-kpi-tile">
            <span>Duelos Vencidos</span>
            <strong>{session.duels_won ?? 0}</strong>
          </div>
          <div className="ceremony-kpi-tile">
            <span>Vitalidade</span>
            <strong>{session.lives}/{session.max_lives}</strong>
          </div>
          <div className="ceremony-kpi-tile gold">
            <span>Fragmentos</span>
            <strong>{build.fragments}</strong>
          </div>
        </div>

        <div className="journey-prep-grid anim-stagger-2">
          <section className="ceremony-subcard">
            <h2 className="jcc-title">Build Preservada para o Próximo Ato</h2>
            <div className="jos-pills">
              {build.grimoire_formation.map((pid) => (
                <span key={pid} className="enemy-power-tag">
                  <PowerSigil powerId={pid} size={16} />
                  <span>{powersMap[pid]?.name || pid}</span>
                  {build.power_upgrades[pid] && <UpgradeStarIcon size={11} />}
                </span>
              ))}
            </div>
            <div className="ceremony-relics-row">
              <span className="j-block-label">Relíquias Equipadas ({build.equipped_artifacts.length}/{build.max_equipped_artifacts})</span>
              <div className="jos-pills">
                {build.equipped_artifacts.length === 0 ? (
                  <span className="jwb-desc">Nenhum artefato equipado até o momento.</span>
                ) : (
                  build.equipped_artifacts.map((aid) => (
                    <span key={aid} className="journey-relic-pill">
                      <ArtifactSigil artifactId={aid} size={16} />
                      <span>{artifactsMap[aid]?.name || aid}</span>
                    </span>
                  ))
                )}
              </div>
            </div>
          </section>

          <section className="ceremony-subcard">
            {passage ? (
              <>
                <h2 className="jcc-title">{passage.domain}</h2>
                <p className="ceremony-prose">{passage.text}</p>
                <p className="jwb-desc">A travessia conserva o grimório e concede +15 Fragmentos e até +1 ponto de Vitalidade.</p>
              </>
            ) : (
              <>
                <h2 className="jcc-title">Escolha da Travessia</h2>
                <p className="ceremony-prose">
                  <strong>Avançar para o Ato {actNum + 1}:</strong> gera um novo domínio procedural mantendo seu grimório,
                  artefatos, aprimoramentos, vitalidade e +15 Fragmentos de travessia.
                </p>
                <p className="jwb-desc" style={{ marginBottom: 0 }}>
                  <FragmentShardIcon size={12} /> <strong>Encerrar Voluntariamente:</strong> consagra o progresso atual
                  como retirada vitoriosa nos seus recordes pessoais, separado das derrotas.
                </p>
              </>
            )}
          </section>
        </div>

        <footer className="ceremony-actions-bar anim-stagger-3">
          <button
            type="button"
            className="btn btn-primary btn-lg"
            disabled={busy}
            onClick={onAdvanceAct}
            data-testid="btn-advance-act"
          >
            <PlayIcon size={15} />
            <span>{passage ? `Seguir ao ${passage.domain}` : `Avançar para o Ato ${actNum + 1} (+15 Frag.)`}</span>
          </button>

          {!passage && (
            <button
              type="button"
              className="btn btn-secondary btn-lg"
              disabled={busy}
              onClick={onConcludeVoluntarily}
              data-testid="btn-conclude-expedition"
            >
              <FlagIcon size={14} />
              <span>Encerrar Expedição e Registrar</span>
            </button>
          )}
        </footer>
      </div>
    </div>
  );
};
