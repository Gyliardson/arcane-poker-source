import { useI18n } from '../i18n';
import { useEffect, useId, useRef } from 'react';
import { arcaneAudio } from '../audio/AudioEngine';
import type { ActionDTO } from '../types/game';
import { PowerSigil } from './PowerSigil';

export function PowerTargetChoice({ title, choices, busy, onSelect, onClose }: {
  title: string;
  choices: { action: ActionDTO; label: string; powerId?: string }[];
  busy: boolean;
  onSelect: (action: ActionDTO) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    arcaneAudio.play('private_choice_open', { volume: 0.68 });
    return () => node?.close();
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby={titleId} className="modal-card investida-dialog" onCancel={(event) => {
      event.preventDefault();
      if (!busy) {
        arcaneAudio.play('ui_cancel', { volume: 0.65 });
        onClose();
      }
    }}>
      <h2 id={titleId}>{title}</h2>
      <div className="spell-target-options">
        {choices.map(({ action, label, powerId }, index) => (
          <button key={label} type="button" autoFocus={index === 0} disabled={busy}
            className="btn btn-secondary" onClick={() => {
              arcaneAudio.play('private_choice_confirm', { volume: 0.75 });
              onSelect(action);
            }}>
            {powerId && <PowerSigil powerId={powerId} size={16} />} {label}
          </button>
        ))}
      </div>
      <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => {
        arcaneAudio.play('ui_cancel', { volume: 0.65 });
        onClose();
      }}>{t('table.cancel')}</button>
    </dialog>
  );
}
