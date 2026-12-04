import { useI18n } from '../i18n';
import { powerName, powerCopy } from '../i18n/gameText';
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
  const { t } = useI18n();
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
        <h2 id="power-lab-title">{t('archive.powers')}</h2>
        <p>{t('archive.powerIntro')}</p>
        <div className="power-lab-fields">
          <label>
            {t('archive.condition')}
            <select autoFocus value={condition.id} onChange={(event) => {
              const selected = conditions.find(({ id }) => id === event.target.value);
              if (!selected) return;
              setCondition(selected);
              setPowers(selected.example);
            }}>
              {conditions.map(({ id, name }) => <option key={id} value={id}>{t('lab.condition.' + id, {}, name)}</option>)}
            </select>
          </label>
          <label>
            {t('archive.rival')}
            <select value={policy} onChange={(event) => setPolicy(event.target.value)}>
              <option value="strategic">{t('archive.heuristicP03')}</option>
              <option value="heuristic">{t('archive.heuristicP02')}</option>
              <option value="passive">{t('archive.passive')}</option>
              <option value="random">{t('archive.randomLegal')}</option>
            </select>
          </label>
        </div>

        <fieldset className="pixel-panel-inset">
          <legend>{t('archive.spellCount', { count: powers.length })}</legend>
          <PowerSlotPicker slots={powers} powers={condition.powers} onChange={setPowers} />
          {condition.powers.filter(({ id }) => powers.includes(id) && ['investida_arcana', 'catalisador'].includes(id)).map((power) => (
            <details key={power.id} className="power-lab-power-rule">
              <summary>{powerName(t, power)}</summary>
              <p>{powerCopy(t, power, 'rules_detail')}</p>
            </details>
          ))}
        </fieldset>

        <label className="power-lab-open">
          <input type="checkbox" checked={open} onChange={(event) => setOpen(event.target.checked)} />
          {t('archive.replay')}
        </label>
        {open && (
          <label className="power-lab-seed">
            {t('archive.publicSeed')}
            <input value={seed} inputMode="numeric" onChange={(event) => setSeed(event.target.value)} />
            <small>{t('archive.seedHelp')}</small>
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="power-lab-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onControl}>{t('archive.arcaneP02')}</button>
          <button type="button" className="btn btn-secondary" onClick={onClose}>{config ? t('archive.toTable') : t('archive.mainMenu')}</button>
          <button type="submit" className="btn btn-primary" disabled={busy || powers.length !== 3 || !validSeed}>
            {t('archive.start')}
          </button>
        </div>
      </form>
    </dialog>
  );
}
