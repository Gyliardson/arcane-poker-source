import { useI18n } from '../i18n';
import { snapshotIssueKey } from '../i18n/playerError';
import type { SnapshotIssue } from '../types/game';
import { powerCopy, powerName } from '../i18n/gameText';
import { useRef, useState } from 'react';
import { SCENE_SPRITES } from '../assets/pixelAssets';
import type { GrimoireCatalog, GrimoireStart, LabSessionConfigDTO, PowerCatalogItem } from '../types/game';
import { ArchetypeEmblem, CrystalIcon, SparkIcon, SwordCrossIcon } from './ArcaneIcons';
import { useModalDialog } from './ModalOverlay';
import { ChoiceDialog, ChoicePicker } from './ChoicePicker';
import { useGrimoireArrangement } from './useGrimoireArrangement';
import { PowerSigil } from './PowerSigil';

function getSlotRoleClass(index: number): string {
  if (index === 3) return 'slot-adapt';
  if (index >= 4) return 'slot-reserve';
  return 'slot-fixed';
}

function slotName(t: ReturnType<typeof useI18n>['t'], index: number) {
  if (index < 3) return t('grimoire.fixedSlot', { slot: index + 1 });
  if (index === 3) return t('grimoire.adaptable');
  return t('grimoire.reserveSlot', { slot: index - 3 });
}

export function PowerSlotPicker({ slots, powers, onChange, busy = false }: {
  slots: string[];
  powers: PowerCatalogItem[];
  onChange: (slots: string[]) => void;
  busy?: boolean;
}) {
  const { t } = useI18n();
  const powersById = Object.fromEntries(powers.map(power => [power.id, power]));
  const [pickerSlot, setPickerSlot] = useState<number | null>(null);
  const arrangement = useGrimoireArrangement(slots, busy, onChange);
  const renderSlot = (id: string, index: number) => {
    const spec = powersById[id];
    const isReserve = index >= 4;
    const roleLabel = slotName(t, index);
    const costLabel = spec?.phase_costs
      ? Object.values(spec.phase_costs).join('/')
      : String(spec?.base_cost ?? 0);

    return (
      <div
        key={index}
        className={`grimoire-slot-card ${getSlotRoleClass(index)} cat-${spec?.category ?? 'manipulation'}`}
        {...arrangement.slotProps(index)}
        aria-disabled={busy || undefined}
      >
        <div className="grimoire-slot-head">
          <div className="grimoire-slot-role-wrap">
            <span className="grimoire-slot-role">{roleLabel}</span>
            <span className="grimoire-slot-tag">
              {index === 3 ? t('grimoire.adaptHint') : isReserve ? t('grimoire.reserveHint') : t('grimoire.fixedHint')}
            </span>
          </div>
          <div className="grimoire-slot-head-right">
            {spec && (
              <span className="cost-crystal" title={t('grimoire.cost')}>
                <CrystalIcon size={11} filled />
                <span className="tabular-nums">{costLabel}</span>
              </span>
            )}
            <span className="vh-card-grip-mark" aria-hidden="true">
              <i /><i /><i /><i /><i /><i />
            </span>
          </div>
        </div>

        <button type="button" className={`vh-plate-medallion-trigger arrange-power-trigger ${isReserve ? 'sm' : ''}`}
          data-testid={`grimoire-power-${index}`}
          data-choice-value={id} disabled={busy}
          aria-haspopup="dialog" aria-expanded={pickerSlot === index}
          aria-label={spec ? t('journey.slotPower', { slot: roleLabel, power: powerName(t, spec) }) : roleLabel}
          onClick={event => {
            if (!arrangement.acceptClick(event.detail)) return;
            event.currentTarget.focus({ preventScroll: true });
            setPickerSlot(index);
          }}>
          <span className={`vh-plate-sigil-well ${isReserve ? 'sm' : ''}`}>
            <PowerSigil powerId={id} size={isReserve ? 32 : 48} />
          </span>
          {spec && <span className="arrange-power-name">{powerName(t, spec)}</span>}
        </button>
        {spec?.summary && (
          <div className="grimoire-slot-summary-clean" title={powerCopy(t, spec, 'rules_detail') || powerCopy(t, spec, 'summary')}>
            {powerCopy(t, spec, 'summary')}
          </div>
        )}
      </div>
    );
  };

  return (
    <div ref={arrangement.scope} className="grimoire-altar-split setup-altar-split">
      <p className="grimoire-formation-sub arrange-hint">{t('grimoire.reorderHint')}</p>
      <div className="grimoire-zone-active">
        <div className="grimoire-zone-label">
          <span>{t('grimoire.active')}</span>
          <span className="grimoire-zone-hint">{t('grimoire.activeCount')}</span>
        </div>
        <div className="grimoire-slots setup-active-grid">
          {slots.slice(0, 4).map((id, idx) => renderSlot(id, idx))}
        </div>
      </div>

      <div className="vh-swap-bridge">
        <span className="vh-swap-bridge-line" />
        <span className="vh-swap-bridge-badge">{t('grimoire.reserveRule')}</span>
        <span className="vh-swap-bridge-line" />
      </div>

      <div className="grimoire-zone-reserve">
        <div className="grimoire-zone-label">
          <span>{t('grimoire.reserves')}</span>
          <span className="grimoire-zone-hint">{t('grimoire.adaptHint')}</span>
        </div>
        <div className="grimoire-slots setup-reserve-grid">
          {slots.slice(4, 6).map((id, offset) => renderSlot(id, offset + 4))}
        </div>
      </div>
      {pickerSlot !== null && (
        <ChoiceDialog medallions label={slotName(t, pickerSlot)} value={slots[pickerSlot]}
          options={powers.map(power => {
            const position = slots.indexOf(power.id);
            const cost = power.phase_costs ? Object.values(power.phase_costs).join('/') : power.base_cost;
            const name = t('grimoire.powerCost', { power: powerName(t, power), cost });
            return {
              id: power.id,
              label: position >= 0 && position !== pickerSlot ? t('journey.slotPower', { slot: slotName(t, position), power: name }) : name,
              decoration: <PowerSigil powerId={power.id} size={32} />,
              equipped: position >= 0,
            };
          })}
          onChoose={id => { arrangement.choose(pickerSlot, id); setPickerSlot(null); }}
          onClose={() => setPickerSlot(null)} />
      )}
    </div>
  );
}

export function GrimoireSetup({ catalog, config, busy, error, snapshotIssue, labMode = false, onClose, onControl, onStart }: {
  catalog: GrimoireCatalog;
  config?: LabSessionConfigDTO | null;
  busy: boolean;
  error: string | null;
  snapshotIssue?: SnapshotIssue;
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
  useModalDialog(dialog);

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
    <dialog
      ref={dialog}
      className="modal-card lab-setup-modal power-lab-setup grimoire-setup-v2 vh-grimoire-workbench"
      aria-labelledby="grimoire-title"
      data-testid="grimoire-setup"
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <form
        className="vh-grimoire-form"
        onSubmit={(event) => {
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
        }}
      >
        {/* Left: Physical Ivory Parchment Rival Dossier (Approved Grimorio A / B.3) */}
        <aside className="vh-dossier-folio vh-mat-parchment vh-brass-clasp" aria-label={t('grimoire.dossier')}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
            <div>
              <div className="journey-eyebrow">
                <SparkIcon size={13} />
                <span>{labMode ? t('grimoire.lab') : t('grimoire.strategic')}</span>
              </div>
              <h2 id="grimoire-title" style={{ fontSize: '1.36rem' }}>{t('grimoire.title')}</h2>
            </div>

            <div className="vh-rival-crest-tabs" role="group" aria-label={t('grimoire.rival')}>
              {catalog.rivals.map(({ id, name }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={rival.id === id}
                  data-dialog-focus={rival.id === id || undefined}
                  disabled={busy}
                  className={`vh-rival-crest-btn ${rival.id === id ? 'active' : ''}`}
                  onClick={() => setRivalId(id)}
                >
                  <ArchetypeEmblem archetypeId={id} isBoss={false} size={34} />
                  <span>{t('content.archetype.' + id + '.name', {}, name)}</span>
                </button>
              ))}
            </div>

            <div className="vh-rival-profile-plate">
              <ArchetypeEmblem archetypeId={rival.id} isBoss={false} size={48} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="vh-rival-select-row">
                  <strong>{t('content.archetype.' + rival.id + '.name', {}, rival.name)}</strong>
                </div>
                <div style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontSize: '0.94rem', color: '#5c421b', marginTop: 4 }}>
                  {t('content.archetype.' + rival.id + '.title', {}, rival.title)}
                </div>
              </div>
            </div>

            <p className="grimoire-dossier-desc">
              {t('content.archetype.' + rival.id + '.description', {}, rival.description)}
            </p>

            <div className="vh-dossier-intel-box">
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

            <div className="vh-dossier-pills">
              <span className="vh-pill-parchment">{t('grimoire.bestOfFive')}</span>
              <span className="vh-pill-parchment">{t('grimoire.fivePhases')}</span>
              <span className="vh-pill-parchment">{t('grimoire.sealed')}</span>
              <span className="vh-pill-parchment">{t('grimoire.betweenHands')}</span>
            </div>
          </div>

          <div className="vh-dossier-cta">
            {snapshotIssue && (
              <p id="grimoire-save-issue" className="decision-error" role="status">
                {t(snapshotIssueKey(snapshotIssue))} {t('recovery.replacement')}
              </p>
            )}
            {error && <p role="alert" className="decision-error">{error}</p>}
            <button type="submit" className={snapshotIssue ? 'btn vh-btn-crimson' : 'btn btn-primary'}
              aria-describedby={snapshotIssue ? 'grimoire-save-issue' : undefined} disabled={busy || !validSeed}>
              <SwordCrossIcon size={15} />
              <span>{t(snapshotIssue ? 'recovery.replaceDuel' : 'grimoire.start')}</span>
            </button>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={onClose}>
              {config ? t('grimoire.backToTable') : t('grimoire.mainMenu')}
            </button>
            {labMode && (
              <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={onControl}>
                {t('grimoire.powersLab')}
              </button>
            )}
          </div>
        </aside>

        {/* Right: Emerald Baize Felt Preparation Bench */}
        <section className="vh-felt-workbench vh-mat-felt" aria-labelledby="grimoire-formation-heading">
          <img src={SCENE_SPRITES.tableSigil} alt="" aria-hidden="true" className="vh-felt-sigil-bg pixel-art" />

          <header className="vh-bench-header">
            <div>
              <div id="grimoire-formation-heading" className="grimoire-section-kicker">
                {t('grimoire.formation')}
              </div>
              <p className="grimoire-formation-sub" style={{ margin: '3px 0 0' }}>
                {t('grimoire.averageCost', { cost: avgCost })}
              </p>
            </div>
            <div className="vh-bench-controls">
              <div className="grimoire-build-choice">
                <span className="grimoire-field-label">{t('grimoire.suggested')}</span>
                <ChoicePicker
                  variant="cards"
                  label={t('grimoire.suggested')}
                  value={catalog.builds.find(build => build.formation.every((id, index) => slots[index] === id))?.id ?? ''}
                  placeholder={t('grimoire.pickFormation')}
                  disabled={busy}
                  options={catalog.builds.map(({ id, name, formation }) => {
                    const active = formation.slice(0, 4).map(pid => powersById[pid]).filter(Boolean);
                    const buildAvg = formatNumber(
                      active.reduce((sum, p) => sum + p.base_cost, 0) / Math.max(1, active.length),
                      { minimumFractionDigits: 1, maximumFractionDigits: 1 },
                    );
                    return {
                      id,
                      label: t('grimoire.build.' + id, {}, name),
                      meta: (
                        <span className="cost-crystal tabular-nums" title={t('grimoire.cost')}>
                          <CrystalIcon size={11} filled />
                          <span>{buildAvg}</span>
                        </span>
                      ),
                      preview: (
                        <>
                          {formation.slice(0, 4).map((pid, idx) => (
                            <span
                              key={`${id}-a-${idx}`}
                              className={`choice-formation-sigil ${idx === 3 ? 'is-adapt' : ''}`}
                              title={powersById[pid] ? powerName(t, powersById[pid]) : pid}
                            >
                              <PowerSigil powerId={pid} size={16} />
                            </span>
                          ))}
                          <span className="choice-formation-divider" aria-hidden="true" />
                          {formation.slice(4, 6).map((pid, idx) => (
                            <span
                              key={`${id}-r-${idx}`}
                              className="choice-formation-sigil is-reserve"
                              title={powersById[pid] ? powerName(t, powersById[pid]) : pid}
                            >
                              <PowerSigil powerId={pid} size={16} />
                            </span>
                          ))}
                        </>
                      ),
                    };
                  })}
                  onChange={id => {
                    const build = catalog.builds.find(option => option.id === id);
                    if (build) setSlots(build.formation);
                  }}
                />
              </div>
            </div>
          </header>

          <PowerSlotPicker
            slots={slots}
            powers={profile.powers}
            onChange={setSlots}
            busy={busy}
          />

          {labMode && (
            <div className="pixel-panel-inset" style={{ padding: '10px 12px' }}>
              <div className="power-lab-fields" style={{ marginBlock: 0 }}>
                <div>
                  <span className="grimoire-field-label">{t('grimoire.duelProfile')}</span>
                  <ChoicePicker label={t('grimoire.duelProfile')} value={profile.id} onChange={setProfileId}
                    options={catalog.profiles.map(({ id, name }) => ({ id, label: t('lab.profile.' + id, {}, name) }))} />
                </div>
                <div>
                  <span className="grimoire-field-label">{t('grimoire.rivalPolicy')}</span>
                  <ChoicePicker label={t('grimoire.rivalPolicy')} value={policy} onChange={setPolicy}
                    options={[
                      { id: 'strategic', label: t('grimoire.policyStrategic') },
                      { id: 'heuristic', label: t('grimoire.policyHeuristics') },
                      { id: 'passive', label: t('grimoire.policyPassive') },
                      { id: 'random', label: t('grimoire.policyRandom') },
                    ]} />
                </div>
                <label className="power-lab-open">
                  <input type="checkbox" checked={open} onChange={(event) => setOpen(event.target.checked)} /> {t('grimoire.openReplay')}
                </label>
              </div>
              {open && (
                <label className="power-lab-seed">
                  {t('grimoire.publicSeed')}
                  <input value={seed} inputMode="numeric" onChange={(event) => setSeed(event.target.value)} />
                  <small>{t('grimoire.seedExplanation')}</small>
                </label>
              )}
            </div>
          )}
        </section>
      </form>
    </dialog>
  );
}
