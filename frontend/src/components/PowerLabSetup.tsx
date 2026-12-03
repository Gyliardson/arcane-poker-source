import React, { useEffect, useRef, useState } from 'react';
import type { LabSessionConfigDTO, PowerLabConditionDTO, PowerLabStart } from '../types/game';
import { PowerSlotPicker } from './GrimoireSetup';

interface Props {
  conditions: PowerLabConditionDTO[];
  config?: LabSessionConfigDTO | null;
  busy: boolean;
  error: string | null;
  onStart: (options: PowerLabStart) => void;
  onClose: () => void;
  onControl: () => void;
}

export function PowerLabSetup({ conditions, config, busy, error, onStart, onClose, onControl }: Props) {
  const initial = conditions.find(({ id }) => id === (config?.power_condition ?? 'aberturas')) ?? conditions[0];
  const [condition, setCondition] = useState(initial);
  const [powers, setPowers] = useState(config?.p0_powers ?? initial.example);
  const [policy, setPolicy] = useState(config?.opponent_policy_id ?? 'strategic');
  const [open, setOpen] = useState(Boolean(config?.open_reproduction));
  const [seed, setSeed] = useState(String(config?.seed ?? 40));
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  const parsedSeed = /^\d+$/.test(seed) ? Number(seed) : NaN;
  const validSeed = !open || Number.isSafeInteger(parsedSeed);

  return (
    <dialog
      ref={dialog}
      className="modal-card lab-setup-modal power-lab-setup"
      data-testid="power-lab-setup"
      aria-labelledby="power-lab-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (powers.length === 3 && validSeed && !busy) {
            onStart({
              power_condition: condition.id,
              p0_powers: powers,
              opponent_policy_id: policy,
              open_reproduction: open,
              ...(open ? { seed: parsedSeed } : {}),
            });
          }
        }}
      >
        <h2 id="power-lab-title">Laboratório de Poderes</h2>
        <p>P03.2A · Melhor de 5 · Três poderes equipados</p>
        <div className="power-lab-fields">
          <label>
            Condição
            <select autoFocus value={condition.id} onChange={(event) => {
              const selected = conditions.find(({ id }) => id === event.target.value);
              if (!selected) return;
              setCondition(selected);
              setPowers(selected.example);
            }}>
              {conditions.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label>
            Rival
            <select value={policy} onChange={(event) => setPolicy(event.target.value)}>
              <option value="strategic">Heurística P03.2A</option>
              <option value="heuristic">Heurística P02</option>
              <option value="passive">Passivo</option>
              <option value="random">Aleatório legal</option>
            </select>
          </label>
        </div>

        <fieldset className="pixel-panel-inset">
          <legend>Grimório ({powers.length}/3)</legend>
          <PowerSlotPicker slots={powers} powers={condition.powers} onChange={setPowers} />
          {condition.powers.filter(({ id }) => powers.includes(id) && ['investida_arcana', 'catalisador'].includes(id)).map((power) => (
            <details key={power.id} className="power-lab-power-rule">
              <summary>{power.name}</summary>
              <p>{power.rules_detail}</p>
            </details>
          ))}
        </fieldset>

        <label className="power-lab-open">
          <input type="checkbox" checked={open} onChange={(event) => setOpen(event.target.checked)} />
          Reprodução aberta
        </label>
        {open && (
          <label className="power-lab-seed">
            Seed pública
            <input value={seed} inputMode="numeric" onChange={(event) => setSeed(event.target.value)} />
            <small>A seed permite reconstruir a distribuição. Use-a para comparar as mesmas cartas.</small>
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="power-lab-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onControl}>Duelo Arcano P02</button>
          <button type="button" className="btn btn-secondary" onClick={onClose}>{config ? 'Voltar à mesa' : 'Menu Principal'}</button>
          <button type="submit" className="btn btn-primary" disabled={busy || powers.length !== 3 || !validSeed}>
            Iniciar ensaio
          </button>
        </div>
      </form>
    </dialog>
  );
}
