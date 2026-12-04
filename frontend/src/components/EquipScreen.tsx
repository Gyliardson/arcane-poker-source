import React, { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { classicEnemyDetail, classicEnemyName } from '../i18n/classicText';
import { powerName } from '../i18n/gameText';
import type { PowerCatalogItem, RunDTO } from '../types/game';
import { ArchetypeEmblem, CrownIcon, EyeIcon, SparkIcon, SwordCrossIcon } from './ArcaneIcons';
import { PowerCard } from './PowerCard';
import { PowerSigil } from './PowerSigil';

interface Props {
  run: RunDTO;
  powersMap: Record<string, PowerCatalogItem>;
  busy: boolean;
  onStartMatch: (powerIds: string[]) => void;
}

const ROMAN_ACTS = ['', 'I', 'II', 'III'];

export const EquipScreen: React.FC<Props> = ({ run, powersMap, busy, onStartMatch }) => {
  const { t } = useI18n();
  const [selected, setSelected] = useState<string[]>(() =>
    run.equipped_powers.length === 3 ? run.equipped_powers : run.grimoire.slice(0, 3)
  );

  useEffect(() => {
    const valid = run.equipped_powers.filter((p) => run.grimoire.includes(p));
    if (valid.length === 3) {
      setSelected(valid);
    } else {
      setSelected(run.grimoire.slice(0, 3));
    }
  }, [run.encounter_index, run.grimoire.join(','), run.equipped_powers.join(',')]);

  const toggle = (pid: string) => {
    setSelected((prev) => {
      if (prev.includes(pid)) {
        return prev.filter((x) => x !== pid);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), pid];
      }
      return [...prev, pid];
    });
  };

  const enemy = run.current_encounter;
  const actRoman = ROMAN_ACTS[enemy.act] || String(enemy.act);
  const reserveCount = Math.max(0, run.grimoire.length - selected.length);

  return (
    <div className="stage-container anim-stage-enter" data-testid="equip-screen">
      <div className="stage-header">
        <span className={`badge-pill ${enemy.is_boss ? 'crimson' : ''}`}>
          {enemy.is_boss ? <CrownIcon size={16} /> : <SparkIcon size={12} />}
          <span className="tabular-nums">
            {enemy.is_boss
              ? t('classic.finalBossStage', { act: actRoman, attempt: run.boss_attempts + 1 })
              : t('classic.encounterStage', { act: actRoman, encounter: run.encounter_number, total: run.total_encounters })}
          </span>
        </span>
        <h1>{t('classic.prepareGrimoire')}</h1>
        <p>{t('classic.prepareHelp')}</p>
      </div>

      <div className="dossier-grid">
        {/* Opponent Scouting Dossier Poster */}
        <section className="dossier-poster" data-testid="enemy-dossier">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
            <ArchetypeEmblem
              archetypeId={enemy.archetype.id}
              isBoss={enemy.is_boss}
              accentColor={enemy.archetype.accent_color}
              size={56}
              className="enemy-shield-wrap"
            />
            <div>
              <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--gold-primary)' }}>
                {enemy.is_boss ? t('classic.finalBoss') : t('classic.opponent')}
              </div>
              <h2
                style={{
                  fontFamily: 'var(--font-display)',
                  margin: '1px 0 0',
                  fontSize: '1.26rem',
                  color: 'var(--gold-spec)',
                }}
              >
                {classicEnemyName(t, enemy.enemy_id, enemy.name)}
              </h2>
              <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', fontFamily: 'var(--font-serif)' }}>
                {classicEnemyDetail(t, enemy, 'title')}
              </div>
            </div>
          </div>

          <p
            style={{
              fontFamily: 'var(--font-serif)',
              fontStyle: 'italic',
              fontSize: '0.95rem',
              color: 'var(--text-soft)',
              lineHeight: 1.4,
              margin: '0 0 12px',
            }}
          >
            {classicEnemyDetail(t, enemy, 'flavor')}
          </p>

          <div style={{ paddingTop: 11, borderTop: '1px solid rgba(201,159,73,0.22)' }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              {t('classic.archetype')}
            </div>
            <div style={{ color: enemy.archetype.accent_color, fontWeight: 700, margin: '3px 0 4px', fontSize: '0.94rem' }}>
              {t('classic.archetypeLabel', {
                name: t(`content.archetype.${enemy.archetype.id}.name`, {}, enemy.archetype.name),
                title: t(`content.archetype.${enemy.archetype.id}.title`, {}, enemy.archetype.title),
              })}
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.38 }}>
              {t(`content.archetype.${enemy.archetype.id}.description`, {}, enemy.archetype.description)}
            </div>
          </div>

          <div style={{ marginTop: 12, paddingTop: 11, borderTop: '1px solid rgba(201,159,73,0.22)' }}>
            <div
              style={{
                fontSize: '0.7rem',
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                marginBottom: 8,
              }}
            >
              {t('classic.scoutedPowers')}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {enemy.scouted_powers.map((pid) => (
                <div key={pid} className="enemy-power-tag" style={{ width: 'fit-content', padding: '4px 9px' }}>
                  <PowerSigil powerId={pid} size={16} />
                  <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>{powersMap[pid] ? powerName(t, powersMap[pid]) : t('game.unknownPower')}</span>
                  <EyeIcon size={12} />
                </div>
              ))}
              {enemy.total_equipped_count > enemy.scouted_powers.length && (
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  {t('classic.hiddenPowers', { count: enemy.total_equipped_count - enemy.scouted_powers.length })}
                </div>
              )}
            </div>
          </div>

          <div style={{ marginTop: 12, paddingTop: 11, borderTop: '1px solid rgba(201,159,73,0.22)' }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 5 }}>
              {t('classic.tableCondition')}
            </div>
            <div className={`badge-pill ${enemy.modifier.id !== 'none' ? 'amber' : ''}`} style={{ marginBottom: 5 }}>
              {t(`content.modifier.${enemy.modifier.id}.name`, {}, enemy.modifier.name)}
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.38 }}>
              {t(`content.modifier.${enemy.modifier.id}.description`, {}, enemy.modifier.description)}
            </div>
          </div>
        </section>

        {/* Player Grimoire Workbench */}
        <section className="pixel-panel">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 12,
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <div>
              <h2 style={{ fontFamily: 'var(--font-display)', margin: 0, color: 'var(--gold-spec)', fontSize: '1.22rem' }}>
                {t('classic.combatGrimoire', { count: run.grimoire.length, capacity: run.grimoire_max_size })}
              </h2>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 2 }}>
                <strong className="tabular-nums" style={{ color: 'var(--cat-protection)' }}>{t('classic.activePowers', { count: selected.length })}</strong>
                {reserveCount > 0 && (
                  <span> &middot; {t('classic.reservePowers', { count: reserveCount })}</span>
                )}
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-lg"
              disabled={busy || selected.length !== 3}
              onClick={() => onStartMatch(selected)}
              data-testid="btn-start-match"
            >
              <SwordCrossIcon size={16} />
              <span>{t('classic.startDuel')}</span>
            </button>
          </div>

          {/* Active Combat Slots on Illuminated Felt */}
          <div style={{ fontSize: '0.71rem', color: 'var(--gold-primary)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 6 }}>
            {t('classic.equippedPowers')}
          </div>
          <div className="active-loadout-altar">
            {[0, 1, 2].map((i) => {
              const pid = selected[i];
              const spec = pid ? powersMap[pid] : null;
              return (
                <button
                  key={i}
                  type="button"
                  className={`loadout-slot-pill ${spec ? '' : 'empty'}`}
                  disabled={!spec}
                  onClick={() => spec && toggle(spec.id)}
                  title={spec ? t('classic.moveToReserve') : t('classic.chooseBelow')}
                >
                  {spec ? (
                    <>
                      <PowerSigil powerId={spec.id} size={32} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 700, fontSize: '0.94rem', color: 'var(--gold-spec)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {powerName(t, spec)}
                        </div>
                        <div style={{ fontSize: '0.71rem', color: 'var(--cat-protection)' }}>
                          {t('classic.slotCost', { slot: i + 1, cost: spec.base_cost })}
                        </div>
                      </div>
                    </>
                  ) : (
                    <span style={{ fontSize: '0.8rem' }}>{t('classic.slotEmpty', { slot: i + 1 })}</span>
                  )}
                </button>
              );
            })}
          </div>

          <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>
            {t('classic.changeLoadout')}
          </div>

          <div className="equip-grimoire-grid">
            {run.grimoire.map((pid) => {
              const spec = powersMap[pid];
              if (!spec) return null;
              const isSel = selected.includes(pid);
              return (
                <PowerCard
                  key={pid}
                  power={spec}
                  interactive
                  compact
                  selected={isSel}
                  badgeText={isSel ? t('classic.equipped') : t('classic.reserve')}
                  badgeClass={isSel ? 'synergy' : 'versatility'}
                  onClick={() => toggle(pid)}
                  testId={`equip-card-${pid}`}
                />
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
