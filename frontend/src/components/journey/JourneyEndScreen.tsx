import React from 'react';
import { useI18n } from '../../i18n';
import { HUD_SPRITES } from '../../assets/pixelAssets';
import type { JourneyArtifactSpec, JourneySessionPayloadDTO, PowerCatalogItem } from '../../types/game';
import { localizeArcaneLabel } from '../../utils/arcaneText';
import { AlertIcon, CrownIcon, FlagIcon, FragmentShardIcon, MenuIcon, PlayIcon, UpgradeStarIcon } from '../ArcaneIcons';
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
  const { t, formatNumber } = useI18n();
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
    ? 'end-tone-victory vh-end-victory vh-mat-trophy'
    : voluntary
    ? 'end-tone-voluntary vh-end-voluntary vh-mat-wood'
    : 'end-tone-defeat vh-end-defeat vh-mat-stone';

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

        <header className="ceremony-banner-hero vh-end-banner">
          {victory && (
            <img src={HUD_SPRITES.laurelLeft} width={16} height={32} alt="" aria-hidden="true" className="pixel-art" />
          )}
          <div className="ceremony-banner-copy">
            <div className="vh-end-crest-medallion" aria-hidden="true">
              {victory ? (
                <CrownIcon size={24} />
              ) : voluntary ? (
                <FlagIcon size={22} />
              ) : (
                <AlertIcon size={22} />
              )}
            </div>
            <div className="journey-eyebrow">
              <span>
                {victory
                  ? isChronicle
                    ? t('journey.end.chronicleWon')
                    : t('journey.end.journeyWon')
                  : voluntary
                  ? t('journey.end.expeditionExit')
                  : isChronicle
                  ? t('journey.end.chronicleLost')
                  : t('journey.end.expeditionLost')}
              </span>
            </div>
            <h1 className="journey-title">
              {victory
                ? reunited
                  ? t('journey.end.board')
                  : t('journey.end.firstSeal')
                : voluntary
                ? t('journey.end.voluntary', { count: session.acts_completed ?? 0 })
                : t('journey.end.vitalityGone')}
            </h1>
            {reunited && (
              <p className="ceremony-prose">
                {t('journey.end.reunited')}
              </p>
            )}
          </div>
          {victory && (
            <img src={HUD_SPRITES.laurelRight} width={16} height={32} alt="" aria-hidden="true" className="pixel-art" />
          )}
        </header>

        <div className="ceremony-kpi-strip tabular-nums anim-stagger-1">
          <div className="ceremony-kpi-tile">
            <span>{t('journey.actsCompleted')}</span>
            <strong>{session.acts_completed ?? 0}</strong>
          </div>
          <div className="ceremony-kpi-tile">
            <span>{t('journey.duelsWon')}</span>
            <strong>{duelsWon}/{duels.length}</strong>
          </div>
          <div className="ceremony-kpi-tile">
            <span>{t('journey.end.streak')}</span>
            <strong>{session.max_win_streak ?? 0}</strong>
          </div>
          <div className="ceremony-kpi-tile gold">
            <span>{t('journey.end.earnings')}</span>
            <strong>{formatNumber(session.fragments_earned_total)}</strong>
          </div>
        </div>

        <div className="vh-ceremony-material-split vh-end-balanced-grid anim-stagger-2">
          <section className={`ceremony-subcard ${victory ? 'vh-ceremony-felt vh-mat-felt' : ''}`}>
            <h2 className="jcc-title">{t('journey.end.progress')}</h2>
            {(() => {
              const openingSet = new Set(initSnap?.grimoire ?? []);
              const slotRoleLabel = (idx: number) =>
                idx < 3
                  ? t('grimoire.fixedSlot', { slot: idx + 1 })
                  : idx === 3
                  ? t('grimoire.adaptable')
                  : t('grimoire.reserveSlot', { slot: idx - 3 });
              return (
                <div className={`vh-end-evolution-grid ${initSnap ? 'dual-col' : 'single-col'}`}>
                  {initSnap && (
                    <div className="vh-evolution-col">
                      <div className="j-block-label">
                        {initSnap.core_id
                          ? t('journey.end.openingWithCore', { core: t(`content.core.${initSnap.core_id}.name`, {}, localizeArcaneLabel(initSnap.core_id)) })
                          : t('journey.end.opening')}
                      </div>
                      <div className="vh-evolution-list">
                        {initSnap.grimoire.map((pid, idx) => (
                          <div
                            key={`init-${pid}-${idx}`}
                            className={`vh-evolution-row ${idx === 4 ? 'reserve-break' : ''} ${idx >= 4 ? 'is-reserve' : ''}`}
                          >
                            <PowerSigil powerId={pid} size={16} />
                            <span className="vh-evolution-name">
                              {t(`content.power.${pid}.name`, {}, powersMap[pid]?.name || pid)}
                            </span>
                            <span className="vh-evolution-role">{slotRoleLabel(idx)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="vh-evolution-col">
                    <div className="j-block-label">{t('journey.end.final', { count: build.power_collection.length })}</div>
                    <div className="vh-evolution-list">
                      {build.grimoire_formation.map((pid, idx) => {
                        const isEvolved = Boolean(initSnap && !openingSet.has(pid));
                        return (
                          <div
                            key={`final-${pid}-${idx}`}
                            className={`vh-evolution-row ${idx === 4 ? 'reserve-break' : ''} ${idx >= 4 ? 'is-reserve' : ''} ${isEvolved ? 'is-evolved' : ''}`}
                          >
                            <PowerSigil powerId={pid} size={16} />
                            <span className="vh-evolution-name">
                              <span>{t(`content.power.${pid}.name`, {}, powersMap[pid]?.name || pid)}</span>
                              {build.power_upgrades[pid] && <UpgradeStarIcon size={11} />}
                            </span>
                            <span className="vh-evolution-role">{slotRoleLabel(idx)}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })()}
          </section>

          <section className={`ceremony-subcard ${victory || voluntary ? 'vh-ceremony-parchment vh-mat-parchment vh-brass-clasp' : 'vh-end-defeat-tablet'}`}>
            <h2 className="jcc-title">{t('journey.end.records')}</h2>
            <div className="vh-end-relics-block">
              <div className="vh-relics-bar-head">
                <span className="j-block-label">
                  {t('journey.relicCount', { current: build.equipped_artifacts.length, total: build.max_equipped_artifacts })}
                </span>
                {build.equipped_artifacts.length === 0 && (
                  <span className="vh-relics-empty-note">{t('journey.noRelics')}</span>
                )}
              </div>
              <div className="vh-relic-sockets-row">
                {build.equipped_artifacts.map((aid) => (
                  <span key={aid} className="journey-relic-pill vh-relic-plaque">
                    <ArtifactSigil artifactId={aid} size={16} />
                    <span>{t(`content.artifact.${aid}.name`, {}, artifactsMap[aid]?.name || aid)}</span>
                  </span>
                ))}
                {Array.from({ length: Math.max(0, build.max_equipped_artifacts - build.equipped_artifacts.length) }).map((_, i) => (
                  <span key={`end-empty-relic-${i}`} className="vh-relic-socket-empty" aria-hidden="true" />
                ))}
              </div>
            </div>
            <div className="jwb-desc tabular-nums vh-end-summary-line">
              <FragmentShardIcon size={14} />
              <span>
                {t('journey.end.summary', {
                  shards: t('journey.shards', { count: build.fragments }),
                  power: Object.keys(build.power_upgrades).length,
                  build: build.build_upgrades.length,
                })}
              </span>
            </div>
            {records && (
              <div className="records-mini-grid tabular-nums" data-testid="journey-personal-records">
                <div><span>{t('journey.end.bestActs')}</span> <strong>{records.best_acts_completed}</strong></div>
                <div><span>{t('journey.end.bestDuels')}</span> <strong>{records.best_duels_won}</strong></div>
                <div><span>{t('journey.end.bestStreak')}</span> <strong>{records.best_win_streak}</strong></div>
                <div><span>{t('journey.end.retreatsLosses')}</span> <strong>{records.voluntary_completions} / {records.defeats}</strong></div>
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
              <span>{t('journey.end.startExpedition')}</span>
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
            <span>{isChronicle ? t('journey.end.replay') : t('journey.end.newExpedition')}</span>
          </button>
          <button type="button" className="btn btn-secondary btn-lg" onClick={onBackToMenu} data-testid="btn-journey-end-menu">
            <MenuIcon size={14} />
            <span>{t('journey.menu')}</span>
          </button>
        </footer>
      </div>
    </div>
  );
};
