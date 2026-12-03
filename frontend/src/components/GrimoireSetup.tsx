import React, { useEffect, useRef, useState } from 'react';
import type { GrimoireCatalog, GrimoireStart, LabSessionConfigDTO, PowerCatalogItem } from '../types/game';
import { ArchetypeEmblem, CrystalIcon, SparkIcon, SwordCrossIcon } from './ArcaneIcons';
import { PowerSigil } from './PowerSigil';

const SLOT_NAMES = ['Fixo 1', 'Fixo 2', 'Fixo 3', 'Adaptável', 'Reserva 1', 'Reserva 2'];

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
                {SLOT_NAMES[index]}
              </label>
              <span className="grimoire-slot-tag">
                {index === 3 ? 'Troca livre entre mãos' : index >= 4 ? 'Banco de reserva' : 'Fixo na mesa'}
              </span>
            </div>
          </div>
          {spec && (
            <span className="cost-crystal" title="Custo de Arcana">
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
              {power.name} ({power.phase_costs ? Object.values(power.phase_costs).join('/') : power.base_cost})
            </option>
          ))}
        </select>
        {spec?.summary && (
          <div className="grimoire-slot-summary-clean" title={spec.rules_detail || spec.summary}>
            {spec.summary}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="grimoire-altar-split setup-altar-split">
      <div className="grimoire-zone-active">
        <div className="grimoire-zone-label">
          <span>Altar Ativo na Mesa (3 Fixos + 1 Adaptável)</span>
          <span className="grimoire-zone-hint">4 poderes disponíveis em combate</span>
        </div>
        <div className="grimoire-slots setup-active-grid">
          {slots.slice(0, 4).map((id, idx) => renderSlot(id, idx))}
        </div>
      </div>

      <div className="grimoire-zone-reserve">
        <div className="grimoire-zone-label">
          <span>Banco de Reservas (2)</span>
          <span className="grimoire-zone-hint">Disponíveis no Showdown para substituir o Adaptável</span>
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
  const avgCost = activeSpecs.length
    ? (activeSpecs.reduce((acc, p) => acc + (p?.base_cost ?? 0), 0) / activeSpecs.length).toFixed(1)
    : '0.0';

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
              <span>{labMode ? 'Laboratório do Grimório' : 'Duelo Independente · Grimório 3+1+2'}</span>
            </div>
            <h2 id="grimoire-title">Preparar Grimório</h2>
          </div>
          <div className="grimoire-meta-pills">
            <span className="badge-pill gold">Melhor de 5</span>
            <span className="badge-pill cyan">5 Fases</span>
            <span className="badge-pill purple">Carta Selada</span>
            <span className="badge-pill emerald">Arcana entre mãos</span>
          </div>
        </header>

        <section className="pixel-panel-inset grimoire-dossier" aria-label="Dossiê do rival">
          <div className="grimoire-dossier-top">
            <div className="prep-emblem-socket sm">
              <ArchetypeEmblem archetypeId={rival.id} isBoss={false} size={44} />
            </div>
            <div className="grimoire-dossier-info">
              <div className="grimoire-rival-row">
                <label htmlFor="grimoire-rival-select" className="grimoire-field-label">Rival</label>
                <select
                  id="grimoire-rival-select"
                  className="grimoire-select"
                  autoFocus
                  value={rival.id}
                  onChange={(event) => setRivalId(event.target.value)}
                >
                  {catalog.rivals.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                </select>
                <strong className="grimoire-rival-title">{rival.title}</strong>
              </div>
              <p className="grimoire-dossier-desc">{rival.description}</p>
            </div>
            <div className="grimoire-recon-inline">
              <span className="grimoire-field-label">Reconhecimento</span>
              <div className="jos-pills">
                {rival.known_powers.map((id) => {
                  const power = catalog.powers.find((item) => item.id === id);
                  return (
                    <span key={id} className="enemy-power-tag">
                      <PowerSigil powerId={id} size={16} />
                      <span>{power?.name ?? id}</span>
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
                Formação do Grimório (3 Fixos &middot; 1 Adaptável &middot; 2 Reservas)
              </div>
              <p className="grimoire-formation-sub">
                Custo médio na mesa: <strong className="tabular-nums" style={{ color: 'var(--cyan-bright)' }}>{avgCost} Arcana</strong> &middot; Troca gratuita do Adaptável após qualquer mão.
              </p>
            </div>
            <label className="grimoire-build-choice">
              <span className="grimoire-field-label">Formação sugerida</span>
              <select
                className="grimoire-select"
                value=""
                onChange={(event) => {
                  const build = catalog.builds.find(({ id }) => id === event.target.value);
                  if (build) setSlots(build.formation);
                }}
              >
                <option value="">Escolher uma formação</option>
                {catalog.builds.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
          </div>
          <PowerSlotPicker slots={slots} powers={profile.powers} onChange={setSlots} />
        </div>

        {labMode && (
          <div className="pixel-panel-inset" style={{ padding: '10px 12px' }}>
            <div className="power-lab-fields" style={{ marginBlock: 0 }}>
              <label>
                <span className="grimoire-field-label">Perfil do duelo</span>
                <select className="grimoire-select" value={profile.id} onChange={(event) => setProfileId(event.target.value)}>
                  {catalog.profiles.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
              <label>
                <span className="grimoire-field-label">Política do rival</span>
                <select className="grimoire-select" value={policy} onChange={(event) => setPolicy(event.target.value)}>
                  <option value="strategic">Estratégica</option>
                  <option value="heuristic">Heurística P02</option>
                  <option value="passive">Passiva</option>
                  <option value="random">Aleatória legal</option>
                </select>
              </label>
              <label className="power-lab-open"><input type="checkbox" checked={open} onChange={(event) => setOpen(event.target.checked)} /> Reprodução aberta</label>
            </div>
            {open && <label className="power-lab-seed">Seed pública
              <input value={seed} inputMode="numeric" onChange={(event) => setSeed(event.target.value)} />
              <small>A seed permite reconstruir a distribuição.</small>
            </label>}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="power-lab-actions">
          {labMode ? (
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={onControl}>Laboratório de Poderes</button>
          ) : (
            <span />
          )}
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={onClose}>{config ? 'Voltar à mesa' : 'Menu Principal'}</button>
          <button type="submit" className="btn btn-primary" disabled={busy || !validSeed}>
            <SwordCrossIcon size={15} />
            <span>Iniciar duelo</span>
          </button>
        </div>
      </form>
    </dialog>
  );
}
