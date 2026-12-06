import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useI18n } from '../i18n';
import { CheckIcon, CloseIcon } from './ArcaneIcons';
import { ModalOverlay } from './ModalOverlay';
import './choicePicker.css';

export type ChoiceOption = {
  id: string;
  label: string;
  lang?: string;
  badge?: string;
  meta?: ReactNode;
  preview?: ReactNode;
  decoration?: ReactNode;
  disabled?: boolean;
  equipped?: boolean;
};

export type ChoiceDialogVariant = 'compact' | 'cards' | 'medallions';

export function ChoiceDialog({
  label,
  value,
  options,
  onChoose,
  onClose,
  medallions = false,
  variant,
}: {
  label: string;
  value: string;
  options: ChoiceOption[];
  onChoose: (value: string) => void;
  onClose: () => void;
  medallions?: boolean;
  variant?: ChoiceDialogVariant;
}) {
  const { t } = useI18n();
  const titleId = useId();
  const resolvedVariant: ChoiceDialogVariant = variant ?? (medallions ? 'medallions' : 'compact');
  const available = options.filter(option => !option.disabled);
  const [active, setActive] = useState(() => available.find(item => item.id === value)?.id ?? available[0]?.id);

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (!available.length || event.altKey || event.ctrlKey || event.metaKey) return;
    const index = available.findIndex(item => item.id === active);
    let next: number;
    switch (event.key) {
      case 'Home': next = 0; break;
      case 'End': next = available.length - 1; break;
      case 'ArrowUp':
      case 'ArrowLeft': next = (Math.max(0, index) + available.length - 1) % available.length; break;
      case 'ArrowDown':
      case 'ArrowRight': next = (index + 1) % available.length; break;
      default: return;
    }
    event.preventDefault();
    const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled');
    buttons[next]?.focus();
  }

  const sheetClass = resolvedVariant === 'medallions'
    ? 'vh-medallion-picker-sheet choice-sheet choice-sheet-medallions vh-brass-clasp'
    : resolvedVariant === 'cards'
      ? 'vh-medallion-picker-sheet choice-sheet choice-sheet-cards vh-brass-clasp'
      : 'vh-medallion-picker-sheet choice-sheet choice-sheet-short vh-brass-clasp';

  const gridClass = resolvedVariant === 'medallions'
    ? 'vh-medallion-picker-grid choice-items'
    : resolvedVariant === 'cards'
      ? 'choice-items choice-items-cards'
      : 'choice-items choice-items-short';

  return (
    <ModalOverlay className="vh-medallion-picker-overlay" aria-labelledby={titleId} onDismiss={onClose} dismissOnBackdrop>
      <div className={sheetClass}>
        <header className="choice-sheet-header">
          <div className="choice-sheet-title-wrap">
            <span className="choice-sheet-diamond" aria-hidden="true" />
            <h3 id={titleId} tabIndex={-1} data-dialog-focus>{label}</h3>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            {t('journey.close')} <CloseIcon size={13} />
          </button>
        </header>
        <div className={gridClass} role="group" aria-labelledby={titleId} onKeyDown={navigate}>
          {options.map(option => {
            const isCurrent = option.id === value;
            const itemClass = isCurrent
              ? 'vh-picker-item choice-option current'
              : option.equipped
                ? 'vh-picker-item choice-option equipped'
                : 'vh-picker-item choice-option';

            return (
              <button
                key={option.id}
                type="button"
                lang={option.lang}
                data-choice-value={option.id}
                tabIndex={option.id === active ? 0 : -1}
                className={itemClass}
                disabled={option.disabled}
                aria-pressed={isCurrent}
                onFocus={() => setActive(option.id)}
                onClick={() => onChoose(option.id)}
              >
                {resolvedVariant === 'cards' ? (
                  <span className="choice-card-shell">
                    <span className="choice-card-head">
                      <span className="choice-option-label">{option.label}</span>
                      <span className="choice-card-right">
                        {option.meta && <span className="choice-option-meta">{option.meta}</span>}
                        <span className={`choice-seal-mark ${isCurrent ? 'active' : ''}`} aria-hidden="true">
                          {isCurrent ? <CheckIcon size={11} /> : <span className="choice-seal-dot" />}
                        </span>
                      </span>
                    </span>
                    {option.preview && <span className="choice-card-preview">{option.preview}</span>}
                  </span>
                ) : resolvedVariant === 'medallions' ? (
                  <>
                    {option.decoration && <span className="choice-medallion-well">{option.decoration}</span>}
                    <span className="choice-option-copy">
                      <span className="choice-option-label">{option.label}</span>
                    </span>
                    {isCurrent && (
                      <span className="choice-seal-mark active" aria-hidden="true">
                        <CheckIcon size={11} />
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    {option.badge && (
                      <span className="choice-crest-badge" aria-hidden="true">{option.badge}</span>
                    )}
                    {option.decoration}
                    <span className="choice-option-copy">
                      <span className="choice-option-label">{option.label}</span>
                      {option.meta && <span className="choice-option-meta">{option.meta}</span>}
                    </span>
                    <span className={`choice-seal-mark ${isCurrent ? 'active' : ''}`} aria-hidden="true">
                      {isCurrent ? <CheckIcon size={11} /> : <span className="choice-seal-dot" />}
                    </span>
                  </>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </ModalOverlay>
  );
}

export function ChoicePicker({
  label,
  value,
  options,
  onChange,
  placeholder,
  disabled,
  testId,
  variant = 'compact',
}: {
  label: string;
  value: string;
  options: ChoiceOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  testId?: string;
  variant?: ChoiceDialogVariant;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const current = options.find(option => option.id === value);
  return (
    <>
      <button
        type="button"
        className="choice-trigger"
        data-testid={testId}
        data-choice-value={value}
        aria-label={label}
        aria-describedby={id}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-disabled={disabled || undefined}
        onClick={event => {
          if (disabled) return;
          event.currentTarget.focus();
          setOpen(true);
        }}
      >
        <span className="choice-trigger-content">
          {current?.badge && <span className="choice-trigger-badge" aria-hidden="true">{current.badge}</span>}
          <span id={id} lang={current?.lang} className="choice-trigger-label">{current?.label ?? placeholder}</span>
        </span>
        <svg className="choice-trigger-caret" width="13" height="9" viewBox="0 0 13 9" aria-hidden="true">
          <path d="M1.5 2L6.5 7L11.5 2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
          <path d="M6.5 0.5L8 2L6.5 3.5L5 2Z" fill="currentColor" opacity="0.6" />
        </svg>
      </button>
      {open && (
        <ChoiceDialog
          label={label}
          value={value}
          options={options}
          variant={variant}
          onClose={() => setOpen(false)}
          onChoose={next => { setOpen(false); onChange(next); }}
        />
      )}
    </>
  );
}
