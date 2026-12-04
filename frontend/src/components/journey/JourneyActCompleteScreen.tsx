import React from 'react';
import { domainName } from './journeyContent';
import { useI18n } from '../../i18n';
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
  const { t, formatNumber } = useI18n();
  const build = session.build!;
  const actNum = session.act_number ?? 1;
  const actMap = session.act_map;
  const bossSummary = session.last_duel_summary;
  const passage = session.chronicle_passage;
  const passageDomain = passage ? t(`journey.passage.${passage.id ?? actNum}.domain`, {}, passage.domain) : '';

  return (
    <div className="journey-stage-screen" data-testid="journey-act-complete-screen">
      <div className="sanctuary-chamber-shell ceremony-chamber-shell act-complete-chamber anim-stage-enter">
        <div className="arena-brass-frame" aria-hidden="true" />

        <header className="ceremony-banner-hero">
          <img src={HUD_SPRITES.laurelLeft} width={16} height={32} alt="" aria-hidden="true" className="pixel-art" />
          <div className="ceremony-banner-copy">
            <div className="journey-eyebrow">
              <CrownIcon size={15} />
              <span>{t('journey.act.guardianDefeated', { act: actMap?.act_roman || actNum })}</span>
            </div>
            <h1 className="journey-title">{t('journey.act.sealBroken', { domain: actMap ? domainName(t, actMap) : '' })}</h1>
            {bossSummary && (
              <p className="journey-subtitle tabular-nums">
                {t('journey.act.victory', { enemy: t(`journey.enemy.${bossSummary.enemy_id}.name`, {}, bossSummary.enemy_name), left: bossSummary.scores[0], right: bossSummary.scores[1] })}
              </p>
            )}
          </div>
          <img src={HUD_SPRITES.laurelRight} width={16} height={32} alt="" aria-hidden="true" className="pixel-art" />
        </header>

        <div className="ceremony-kpi-strip tabular-nums anim-stagger-1">
          <div className="ceremony-kpi-tile">
            <span>{t('journey.actsCompleted')}</span>
            <strong>{session.acts_completed ?? actNum}</strong>
          </div>
          <div className="ceremony-kpi-tile">
            <span>{t('journey.duelsWon')}</span>
            <strong>{session.duels_won ?? 0}</strong>
          </div>
          <div className="ceremony-kpi-tile">
            <span>{t('journey.vitality')}</span>
            <strong>{session.lives}/{session.max_lives}</strong>
          </div>
          <div className="ceremony-kpi-tile gold">
            <span>{t('journey.act.shards')}</span>
            <strong>{formatNumber(build.fragments)}</strong>
          </div>
        </div>

        <div className="journey-prep-grid anim-stagger-2">
          <section className="ceremony-subcard">
            <h2 className="jcc-title">{t('journey.act.nextLineup')}</h2>
            <div className="jos-pills">
              {build.grimoire_formation.map((pid) => (
                <span key={pid} className="enemy-power-tag">
                  <PowerSigil powerId={pid} size={16} />
                  <span>{t(`content.power.${pid}.name`, {}, powersMap[pid]?.name || pid)}</span>
                  {build.power_upgrades[pid] && <UpgradeStarIcon size={11} />}
                </span>
              ))}
            </div>
            <div className="ceremony-relics-row">
              <span className="j-block-label">{t('journey.relicCount', { current: build.equipped_artifacts.length, total: build.max_equipped_artifacts })}</span>
              <div className="jos-pills">
                {build.equipped_artifacts.length === 0 ? (
                  <span className="jwb-desc">{t('journey.noRelics')}</span>
                ) : (
                  build.equipped_artifacts.map((aid) => (
                    <span key={aid} className="journey-relic-pill">
                      <ArtifactSigil artifactId={aid} size={16} />
                      <span>{t(`content.artifact.${aid}.name`, {}, artifactsMap[aid]?.name || aid)}</span>
                    </span>
                  ))
                )}
              </div>
            </div>
          </section>

          <section className="ceremony-subcard">
            {passage ? (
              <>
                <h2 className="jcc-title">{passageDomain}</h2>
                <p className="ceremony-prose">{t(`journey.passage.${passage.id ?? actNum}.text`, {}, passage.text)}</p>
                <p className="jwb-desc">{t('journey.act.crossing')}</p>
              </>
            ) : (
              <>
                <h2 className="jcc-title">{t('journey.act.choice')}</h2>
                <p className="ceremony-prose">
                  {t('journey.act.advanceDetail', { act: actNum + 1 })}
                </p>
                <p className="jwb-desc" style={{ marginBottom: 0 }}>
                  <FragmentShardIcon size={12} /> {t('journey.act.finishDetail')}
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
            <span>{passage ? t('journey.act.follow', { domain: passageDomain }) : t('journey.act.advance', { act: actNum + 1 })}</span>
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
              <span>{t('journey.act.conclude')}</span>
            </button>
          )}
        </footer>
      </div>
    </div>
  );
};
