import { useI18n } from '../i18n';
import { useEffect, useRef } from 'react';
import { arcaneAudio } from '../audio/AudioEngine';
import type { CardDTO } from '../types/game';
import { PlayingCard } from './PlayingCard';
import { PowerSigil } from './PowerSigil';

interface Props {
  original: CardDTO | null;
  options: CardDTO[];
  busy: boolean;
  mustReplace?: boolean;
  actionError?: string | null;
  onChoose: (index: number) => void;
}

export function InvestidaChoice({ original, options, busy, mustReplace = false, actionError, onChoose }: Props) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    arcaneAudio.play('private_choice_open', { volume: 0.72 });
    return () => node?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="modal-card investida-dialog"
      aria-labelledby="investida-title"
      data-testid="modal-investida"
      onCancel={(event) => event.preventDefault()}
    >
      <h2 id="investida-title"><PowerSigil powerId="investida_arcana" size={32} /> {t('content.power.investida_arcana.name', {}, t('board.rush'))}</h2>
      <p>{mustReplace ? t('board.rushReplace', { card: original?.label ?? t('board.rushOriginal') }) :
        t('board.rushHint')}</p>
      {actionError && <p role="alert" className="decision-error">{actionError}</p>}
      <div className="investida-options">
        {(mustReplace ? options : [...options, original]).map((card, index) => {
          const label = index === 2 ? t('board.rushKeep') : index === 0 ? t('board.rushFirst') : t('board.rushSecond');
          return (
            <button
              key={index}
              type="button"
              className="btn btn-secondary investida-option"
              disabled={busy}
              aria-label={card ? t('board.rushChoice', { label, card: card.label }) : label}
              onClick={() => {
                arcaneAudio.play('private_choice_confirm', { volume: 0.78 });
                onChoose(index);
              }}
              data-testid={`investida-choice-${index}`}
            >
              <PlayingCard card={card} size="md" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </dialog>
  );
}

export function CatalystCharges({ charges, side }: { charges?: number; side: 'me' | 'opponent' }) {
  const { t } = useI18n();
  if (!charges) return null;
  return (
    <span className="catalyst-charges" data-testid={`catalyst-charges-${side}`}>
      <PowerSigil powerId="catalisador" size={16} />
      <span>{t('board.catalyst', { charges })}</span>
    </span>
  );
}
