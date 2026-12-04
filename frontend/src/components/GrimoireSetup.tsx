import { useI18n } from '../i18n';
import { powerCopy, powerName } from '../i18n/gameText';
import React, { useEffect, useRef, useState } from 'react';
import type { GrimoireCatalog, GrimoireStart, LabSessionConfigDTO, PowerCatalogItem } from '../types/game';
import { ArchetypeEmblem, CrystalIcon, SparkIcon, SwordCrossIcon } from './ArcaneIcons';
import { PowerSigil } from './PowerSigil';

function getSlotRoleClass(index: number): string {
  if (index === 3) return 'slot-adapt';
  if (index >= 4) return 'slot-reserve';
  return 'slot-fixed';
}

export function PowerSlotPicker({ slots, powers, onChange }: {
  slots: string[];
  powers: PowerCatalogItem[];
  onChange: (slots: string[]) => void;
}) {
  const { t } = useI18n();
  const powersById = Object.fromEntries(powers.map((p) => [p.id, p]));

  const renderSlot = (id: string, index: number) => {
    const spec = powersById[id];
    const selectId = `grimoire-slot-select-${index}`;
    const costLabel = spec?.phase_costs
      ? Object.values(spec.phase_costs).join('/')
      : String(spec?.base_cost ?? 0);
    return (
      <div
        key={index}
        className={`grimoire-slot-card ${getSlotRoleClass(index)} cat-${spec?.category ?? 'manipulation'}`}
      >
        <div className="grimoire-slot-head">
          <div className="grimoire-slot-id">
            <PowerSigil powerId={id} size={32} />
            <div className="grimoire-slot-role-wrap">
              <label htmlFor={selectId} className="grimoire-slot-role">
                {index < 3 ? t('grimoire.fixedSlot', { slot: index + 1 }) : index === 3 ? t('grimoire.adaptable') : t('grimoire.reserveSlot', { slot: index - 3 })}
              </label>
              <span className="grimoire-slot-tag">
                {index === 3 ? t('grimoire.adaptHint') : index >= 4 ? t('grimoire.reserveHint') : t('grimoire.fixedHint')}
              </span>
            </div>
          </div>
          {spec && (
            <span className="cost-crystal" title={t('grimoire.cost')}>
              <CrystalIcon size={11} filled />
              <span className="tabular-nums">{costLabel}</span>
            </span>
          )}
        </div>
        <select
          id={selectId}
          className="grimoire-select"
          value={id}
          onChange={(event) => {
            const selected = event.target.value;
            const previous = slots.indexOf(selected);
            const updated = slots.slice();
            updated[index] = selected;
            if (previous >= 0 && previous !== index) updated[previous] = id;
            onChange(updated);
          }}
        >
          {powers.map((power) => (
            <option key={power.id} value={power.id}>
              {t('grimoire.powerCost', { power: powerName(t, power), cost: power.phase_costs ? Object.values(power.phase_costs).join('/') : power.base_cost })}
            </option>
          ))}
        </select>
        {spec?.summary && (
          <div className="grimoire-slot-summary-clean" title={powerCopy(t, spec, 'rules_detail') || powerCopy(t, spec, 'summary')}>
            {powerCopy(t, spec, 'summary')}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="grimoire-altar-split setup-altar-split">
      <div className="grimoire-zone-active">
        <div className="grimoire-zone-label">
          <span>{t('grimoire.active')}</span>
          <span className="grimoire-zone-hint">{t('grimoire.activeCount')}</span>
        </div>
        <div className="grimoire-slots setup-active-grid">
          {slots.slice(0, 4).map((id, idx) => renderSlot(id, idx))}
        </div>
      </div>

      <div className="grimoire-zone-reserve">
        <div className="grimoire-zone-label">
          <span>{t('grimoire.reserves')}</span>
          <span className="grimoire-zone-hint">{t('grimoire.reserveRule')}</span>
        </div>
        <div className="grimoire-slots setup-reserve-grid">
          {slots.slice(4, 6).map((id, offset) => renderSlot(id, offset + 4))}
        </div>
      </div>
    </div>
  );
}

export function GrimoireSetup({ catalog, config, busy, error, labMode = false, onClose, onControl, onStart }: {
  catalog: GrimoireCatalog;
  config?: LabSessionConfigDTO | null;
  busy: boolean;
  error: string | null;
  labMode?: boolean;
  onClose: () => void;
  onControl: () => void;
  onStart: (options: GrimoireStart) => void;
}) {
  const { t, formatNumber } = useI18n();
  const [slots, setSlots] = useState(config?.p0_powers ?? catalog.example);
  const [profileId, setProfileId] = useState(config?.power_condition ?? catalog.profiles[0].id);
  const [rivalId, setRivalId] = useState(config?.opponent_archetype ?? 'calculista');
  const [policy, setPolicy] = useState(config?.opponent_policy_id ?? 'strategic');
  const [open, setOpen] = useState(Boolean(config?.open_reproduction));
  const [seed, setSeed] = useState(String(config?.seed ?? 40));
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  const rival = catalog.rivals.find(({ id }) => id === rivalId) ?? catalog.rivals[0];
  const profile = labMode
    ? (catalog.profiles.find(({ id }) => id === profileId) ?? catalog.profiles[0])
    : catalog.profiles[0];
  const parsedSeed = /^\d+$/.test(seed) ? Number(seed) : NaN;
  const validSeed = !labMode || !open || Number.isSafeInteger(parsedSeed);

  const powersById = Object.fromEntries(profile.powers.map((p) => [p.id, p]));
  const activeSpecs = slots.slice(0, 4).map((id) => powersById[id]).filter(Boolean);
  const avgCost = formatNumber(activeSpecs.reduce((sum, power) => sum + power.base_cost, 0) / Math.max(1, activeSpecs.length), { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  return (
    <dialog ref={dialog} className="modal-card lab-setup-modal power-lab-setup grimoire-setup-v2" aria-labelledby="grimoire-title"
      data-testid="grimoire-setup" onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}>
      <form className="grimoire-setup-form" onSubmit={(event) => {
        event.preventDefault();
        if (busy || !validSeed) return;
        onStart({
          power_condition: labMode ? profile.id : catalog.profiles[0].id,
          p0_powers: slots,
          opponent_archetype: rival.id,
          opponent_policy_id: labMode ? policy : 'strategic',
          open_reproduction: labMode ? open : false,
          ...(labMode && open ? { seed: parsedSeed } : {}),
        });
      }}>
        <header className="grimoire-setup-header">
          <div>
            <div className="journey-eyebrow">
              <SparkIcon size={14} />
              <span>{labMode ? t('grimoire.lab') : t('grimoire.strategic')}</span>
            </div>
            <h2 id="grimoire-title">{t('grimoire.title')}</h2>
          </div>
          <div className="grimoire-meta-pills">
            <span className="badge-pill gold">{t('grimoire.bestOfFive')}</span>
            <span className="badge-pill cyan">{t('grimoire.fivePhases')}</span>
            <span className="badge-pill purple">{t('grimoire.sealed')}</span>
            <span className="badge-pill emerald">{t('grimoire.betweenHands')}</span>
          </div>
        </header>

        <section className="pixel-panel-inset grimoire-dossier" aria-label={t('grimoire.dossier')}>
          <div className="grimoire-dossier-top">
            <div className="prep-emblem-socket sm">
              <ArchetypeEmblem archetypeId={rival.id} isBoss={false} size={44} />
            </div>
            <div className="grimoire-dossier-info">
              <div className="grimoire-rival-row">
                <label htmlFor="grimoire-rival-select" className="grimoire-field-label">{t('grimoire.rival')}</label>
                <select
                  id="grimoire-rival-select"
                  className="grimoire-select"
                  autoFocus
                  value={rival.id}
                  onChange={(event) => setRivalId(event.target.value)}
                >
                  {catalog.rivals.map(({ id, name }) => <option key={id} value={id}>{t('content.archetype.' + id + '.name', {}, name)}</option>)}
                </select>
                <strong className="grimoire-rival-title">{t('content.archetype.' + rival.id + '.title', {}, rival.title)}</strong>
              </div>
              <p className="grimoire-dossier-desc">{t('content.archetype.' + rival.id + '.description', {}, rival.description)}</p>
            </div>
            <div className="grimoire-recon-inline">
              <span className="grimoire-field-label">{t('grimoire.scouting')}</span>
              <div className="jos-pills">
                {rival.known_powers.map((id) => {
                  const power = catalog.powers.find((item) => item.id === id);
                  return (
                    <span key={id} className="enemy-power-tag">
                      <PowerSigil powerId={id} size={16} />
                      <span>{power ? powerName(t, power) : id}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        <div className="grimoire-formation-section setup-formation-v2">
          <div className="grimoire-formation-head">
            <div>
              <div id="grimoire-formation-heading" className="grimoire-section-kicker">
                {t('grimoire.formation')}
              </div>
              <p className="grimoire-formation-sub">
                {t('grimoire.averageCost', { cost: avgCost })}
              </p>
            </div>
            <label className="grimoire-build-choice">
              <span className="grimoire-field-label">{t('grimoire.suggested')}</span>
              <select
                className="grimoire-select"
                value=""
                onChange={(event) => {
                  const build = catalog.builds.find(({ id }) => id === event.target.value);
                  if (build) setSlots(build.formation);
                }}
              >
                <option value="">{t('grimoire.pickFormation')}</option>
                {catalog.builds.map(({ id, name }) => <option key={id} value={id}>{t('grimoire.build.' + id , {}, name)}</option>)}
              </select>
            </label>
          </div>
          <PowerSlotPicker slots={slots} powers={profile.powers} onChange={setSlots} />
        </div>

        {labMode && (
          <div className="pixel-panel-inset" style={{ padding: '10px 12px' }}>
            <div className="power-lab-fields" style={{ marginBlock: 0 }}>
              <label>
                <span className="grimoire-field-label">{t('grimoire.duelProfile')}</span>
                <select className="grimoire-select" value={profile.id} onChange={(event) => setProfileId(event.target.value)}>
                  {catalog.profiles.map(({ id, name }) => <option key={id} value={id}>{t('lab.profile.' + id, {}, name)}</option>)}
                </select>
              </label>
              <label>
                <span className="grimoire-field-label">{t('grimoire.rivalPolicy')}</span>
                <select className="grimoire-select" value={policy} onChange={(event) => setPolicy(event.target.value)}>
                  <option value="strategic">{t('grimoire.policyStrategic')}</option>
                  <option value="heuristic">{t('grimoire.policyHeuristics')}</option>
                  <option value="passive">{t('grimoire.policyPassive')}</option>
                  <option value="random">{t('grimoire.policyRandom')}</option>
                </select>
              </label>
              <label className="power-lab-open"><input type="checkbox" checked={open} onChange={(event) => setOpen(event.target.checked)} /> {t('grimoire.openReplay')}</label>
            </div>
            {open && <label className="power-lab-seed">{t('grimoire.publicSeed')}
              <input value={seed} inputMode="numeric" onChange={(event) => setSeed(event.target.value)} />
              <small>{t('grimoire.seedExplanation')}</small>
            </label>}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="power-lab-actions">
          {labMode ? (
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={onControl}>{t('grimoire.powersLab')}</button>
          ) : (
            <span />
          )}
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={onClose}>{config ? t('grimoire.backToTable') : t('grimoire.mainMenu')}</button>
          <button type="submit" className="btn btn-primary" disabled={busy || !validSeed}>
            <SwordCrossIcon size={15} />
            <span>{t('grimoire.start')}</span>
          </button>
        </div>
      </form>
    </dialog>
  );
}
