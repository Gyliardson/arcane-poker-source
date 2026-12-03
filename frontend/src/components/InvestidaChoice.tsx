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
  onChoose: (index: number) => void;
}

export function InvestidaChoice({ original, options, busy, mustReplace = false, onChoose }: Props) {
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
      <h2 id="investida-title"><PowerSigil powerId="investida_arcana" size={32} /> Investida Arcana</h2>
      <p>{mustReplace ? `Escolha a carta que substitui ${original?.label ?? 'a privada escolhida'}.` :
        'Escolha uma das duas próximas cartas ou conserve a sua.'}</p>
      <div className="investida-options">
        {(mustReplace ? options : [...options, original]).map((card, index) => {
          const label = index === 2 ? 'Conservar' : index === 0 ? 'Substituir pela 1ª' : 'Substituir pela 2ª';
          return (
            <button
              key={index}
              type="button"
              className="btn btn-secondary investida-option"
              disabled={busy}
              aria-label={card ? `${label}: ${card.label}` : label}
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
  if (!charges) return null;
  return (
    <span className="catalyst-charges" data-testid={`catalyst-charges-${side}`}>
      <PowerSigil powerId="catalisador" size={16} />
      <span>Catalisador {charges}</span>
    </span>
  );
}
