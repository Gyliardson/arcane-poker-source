import React from 'react';
import { HUD_SPRITES } from '../../assets/pixelAssets';
import type { JourneyArtifactSpec, JourneySessionPayloadDTO, PowerCatalogItem } from '../../types/game';
import { localizeArcaneLabel } from '../../utils/arcaneText';
import { CrownIcon, FlagIcon, FragmentShardIcon, MenuIcon, PlayIcon, UpgradeStarIcon } from '../ArcaneIcons';
import { ArtifactSigil } from '../ArtifactSigil';
import { PowerSigil } from '../PowerSigil';

interface Props {
  session: JourneySessionPayloadDTO;
  powersMap: Record<string, PowerCatalogItem>;
  artifactsMap: Record<string, JourneyArtifactSpec>;
  busy: boolean;
  onNewJourney: () => void;
  onStartExpeditionFromChronicle?: () => void;
  onBackToMenu: () => void;
}

export const JourneyEndScreen: React.FC<Props> = ({
  session,
  powersMap,
  artifactsMap,
  busy,
  onNewJourney,
  onStartExpeditionFromChronicle,
  onBackToMenu,
}) => {
  const victory = session.stage === 'victory';
  const voluntary = session.stage === 'voluntary_end';
  const isChronicle = session.mode === 'chronicle';
  const reunited = victory && isChronicle && (session.chronicle_stages ?? 1) > 1;
  const build = session.build!;
  const initSnap = session.initial_build_snapshot;
  const duels = session.history.filter((h) => h.type === 'duel');
  const duelsWon = duels.filter((h) => h.won).length;
  const records = session.records;
  const endToneClass = victory
    ? 'end-tone-victory'
    : voluntary
    ? 'end-tone-voluntary'
    : 'end-tone-defeat';

  return (
    <div
      className="journey-stage-screen"
      data-testid={
        victory
          ? 'journey-victory-screen'
          : voluntary
          ? 'journey-voluntary-end-screen'
          : 'journey-defeat-screen'
      }
    >
      <div className={`sanctuary-chamber-shell ceremony-chamber-shell anim-stage-enter ${endToneClass}`}>
        <div className="arena-brass-frame" aria-hidden="true" />

        <header className="ceremony-banner-hero">
          <img src={HUD_SPRITES.laurelLeft} width={16} height={32} alt="" aria-hidden="true" className="pixel-art" />
          <div className="ceremony-banner-copy">
            <div className="journey-eyebrow">
              {voluntary ? <FlagIcon size={15} /> : <CrownIcon size={15} />}
              <span>
                {victory
                  ? isChronicle
                    ? 'Travessia Concluída'
                    : 'Jornada Concluída com Glória'
                  : voluntary
                  ? 'Expedição Encerrada Voluntariamente'
                  : isChronicle ? 'Travessia Interrompida' : 'Expedição Interrompida por Derrota'}
              </span>
            </div>
            <h1 className="journey-title">
              {victory
                ? reunited ? 'O Tabuleiro Foi Reunido' : 'O Primeiro Selo Foi Reconquistado'
                : voluntary
                ? `Retirada Consagrada · ${session.acts_completed ?? 0} Ato(s) Concluído(s)`
                : 'Vitalidade Esgotada nos Domínios do Véu'}
            </h1>
            {reunited && (
              <p className="ceremony-prose">
                A travessia está aberta. Mesmo com os três selos reunidos, os caminhos do Véu mudam a cada retorno.
                Agora os cartógrafos chamam essas incursões de Expedições.
              </p>
            )}
          </div>
          <img src={HUD_SPRITES.laurelRight} width={16} height={32} alt="" aria-hidden="true" className="pixel-art" />
        </header>

        <div className="ceremony-kpi-strip tabular-nums anim-stagger-1">
          <div className="ceremony-kpi-tile">
            <span>Atos Concluídos</span>
            <strong>{session.acts_completed ?? 0}</strong>
          </div>
          <div className="ceremony-kpi-tile">
            <span>Duelos Vencidos</span>
            <strong>{duelsWon}/{duels.length}</strong>
          </div>
          <div className="ceremony-kpi-tile">
            <span>Melhor Sequência</span>
            <strong>{session.max_win_streak ?? 0}</strong>
          </div>
          <div className="ceremony-kpi-tile gold">
            <span>Fragmentos Ganhos</span>
            <strong>{session.fragments_earned_total}</strong>
          </div>
        </div>

        <div className="journey-prep-grid anim-stagger-2">
          <section className="ceremony-subcard">
            <h2 className="jcc-title">Evolução do Grimório</h2>
            {initSnap && (
              <div className="ceremony-grimoire-block">
                <div className="j-block-label">
                  Abertura ({initSnap.core_id ? localizeArcaneLabel(initSnap.core_id) : 'Inicial'})
                </div>
                <div className="jos-pills">
                  {initSnap.grimoire.map((pid) => (
                    <span key={pid} className="enemy-power-tag">
                      <PowerSigil powerId={pid} size={16} />
                      <span>{powersMap[pid]?.name || pid}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
            <div className="ceremony-grimoire-block">
              <div className="j-block-label">Formação Final (6 espaços · {build.power_collection.length} na coleção)</div>
              <div className="jos-pills">
                {build.grimoire_formation.map((pid) => (
                  <span key={pid} className="enemy-power-tag">
                    <PowerSigil powerId={pid} size={16} />
                    <span>{powersMap[pid]?.name || pid}</span>
                    {build.power_upgrades[pid] && <UpgradeStarIcon size={11} />}
                  </span>
                ))}
              </div>
            </div>
          </section>

          <section className="ceremony-subcard">
            <h2 className="jcc-title">Relíquias &amp; Recordes Pessoais</h2>
            <div className="jos-pills">
              {build.equipped_artifacts.length === 0 ? (
                <span className="jwb-desc">Nenhum artefato equipado nesta jornada.</span>
              ) : (
                build.equipped_artifacts.map((aid) => (
                  <span key={aid} className="journey-relic-pill">
                    <ArtifactSigil artifactId={aid} size={16} />
                    <span>{artifactsMap[aid]?.name || aid}</span>
                  </span>
                ))
              )}
            </div>
            <div className="jwb-desc tabular-nums">
              <FragmentShardIcon size={13} /> Saldo final: <strong>{build.fragments} Fragmentos</strong> &middot;{' '}
              Aprimoramentos: <strong>{Object.keys(build.power_upgrades).length}</strong> &middot;{' '}
              Capacidades: <strong>{build.build_upgrades.length}</strong>
            </div>
            {records && (
              <div className="records-mini-grid tabular-nums" data-testid="journey-personal-records">
                <div><span>Melhor Ato</span> <strong>{records.best_acts_completed}</strong></div>
                <div><span>Melhor Duelos</span> <strong>{records.best_duels_won}</strong></div>
                <div><span>Maior Sequência</span> <strong>{records.best_win_streak}</strong></div>
                <div><span>Retiradas / Derrotas</span> <strong>{records.voluntary_completions} / {records.defeats}</strong></div>
              </div>
            )}
          </section>
        </div>

        <footer className="ceremony-actions-bar anim-stagger-3">
          {isChronicle && victory && onStartExpeditionFromChronicle && (
            <button
              type="button"
              className="btn btn-primary btn-lg"
              disabled={busy}
              onClick={onStartExpeditionFromChronicle}
              data-testid="btn-chronicle-to-expedition"
            >
              <PlayIcon size={14} />
              <span>Iniciar Expedição Procedural</span>
            </button>
          )}
          <button
            type="button"
            className={isChronicle && victory ? 'btn btn-secondary btn-lg' : 'btn btn-primary btn-lg'}
            disabled={busy}
            onClick={onNewJourney}
            data-testid="btn-journey-new-after-end"
          >
            <PlayIcon size={14} />
            <span>{isChronicle ? 'Rejogar a Travessia' : 'Nova Expedição'}</span>
          </button>
          <button type="button" className="btn btn-secondary btn-lg" onClick={onBackToMenu} data-testid="btn-journey-end-menu">
            <MenuIcon size={14} />
            <span>Menu Principal</span>
          </button>
        </footer>
      </div>
    </div>
  );
};
