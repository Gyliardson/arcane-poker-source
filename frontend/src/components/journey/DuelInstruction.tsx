import { useEffect, useRef, useState } from 'react';
import { arcaneAudio } from '../../audio/AudioEngine';
import { useI18n } from '../../i18n';
import { AlertIcon, CheckIcon, ChevronsRightIcon, CloseIcon, CodexIcon, SparkIcon } from '../ArcaneIcons';

export type InstructionPlacement =
  | 'under-score'
  | 'under-codex'
  | 'lower-right'
  | 'center-trial'
  | 'board-right'
  | 'top-right-free';

interface Props {
  id: string;
  heading: string;
  explanation: string;
  playing: boolean;
  instructingAction: boolean;
  selectingTarget?: boolean;
  codexVisited?: boolean;
  stepNumber?: number;
  totalSteps?: number;
  onNext?: () => void;
  onQuizAnswer?: () => void;
  onCancelTarget?: () => void;
  onOpenCodex?: () => void;
  error?: string | null;
}

function placementForStep(id: string): InstructionPlacement {
  if (id === 'goal') return 'under-score';
  if (id === 'codex') return 'under-codex';
  if (id === 'table') return 'lower-right';
  if (id === 'ranking') return 'center-trial';
  if (id === 'omen' || id === 'transmute' || id === 'reveal') return 'board-right';
  return 'top-right-free';
}

/* Miniature decorative parchment card glyphs for the ranking comparison quiz (100% aria-hidden). */
function QuizCardGraphic({ kind }: { kind: 'pair' | 'three' }) {
  const isPair = kind === 'pair';
  const cards = isPair
    ? [{ x: 2, y: 3, red: false }, { x: 22, y: 3, red: true }]
    : [{ x: 2, y: 3, red: true }, { x: 18, y: 3, red: false }, { x: 34, y: 3, red: true }];
  const width = isPair ? 44 : 56;
  return (
    <svg className="duel-quiz-mini-cards" width={width} height={28} viewBox={`0 0 ${width} 28`} aria-hidden="true" focusable="false">
      {cards.map((c, idx) => (
        <g key={idx} transform={`translate(${c.x}, ${c.y})`}>
          <rect x="0" y="0" width="18" height="22" rx="2" fill="#f7f0df" stroke="#bfa77d" strokeWidth="1.2" />
          <rect x="1.8" y="1.8" width="14.4" height="18.4" rx="1" fill="none" stroke="rgba(191,167,125,0.45)" strokeWidth="0.7" />
          {isPair ? (
            /* Crown glyph representing King rank without literal copy */
            <path d="M4.5 14.5 L5.5 8.5 L9 11 L12.5 8.5 L13.5 14.5 Z" fill={c.red ? '#b82532' : '#1b2230'} />
          ) : (
            /* Crisp geometric 7 numeral path */
            <path d="M5.6 7.4 H12.4 L8.4 15.6" fill="none" stroke={c.red ? '#b82532' : '#1b2230'} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          )}
          <circle cx="9" cy="17.8" r="1.4" fill={c.red ? '#b82532' : '#1b2230'} />
        </g>
      ))}
    </svg>
  );
}

export function DuelInstruction({
  id,
  heading,
  explanation,
  playing,
  instructingAction,
  selectingTarget = false,
  codexVisited = false,
  stepNumber,
  totalSteps,
  onNext,
  onQuizAnswer,
  onCancelTarget,
  onOpenCodex,
  error,
}: Props) {
  const { t } = useI18n();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [incorrect, setIncorrect] = useState(false);

  useEffect(() => {
    setIncorrect(false);
  }, [id]);

  useEffect(() => {
    if (!playing && !instructingAction && !document.querySelector('dialog:modal')) {
      headingRef.current?.focus({ preventScroll: true });
    }
  }, [id, playing, instructingAction]);

  const placement = placementForStep(id);
  const kindTag = onQuizAnswer
    ? t('onboarding.quizTag')
    : instructingAction
      ? t('onboarding.actionTag')
      : stepNumber
        ? t('onboarding.readTag')
        : null;

  return (
    <section
      className={`duel-instruction vh-brass-clasp placement-${placement}${playing ? ' is-hidden' : ''}${instructingAction ? ' is-action' : ''}${onQuizAnswer ? ' is-quiz' : ''}`}
      aria-labelledby={playing ? undefined : 'duel-instruction-heading'}
      aria-hidden={playing}
      data-testid="duel-instruction"
      data-step={playing ? undefined : id}
      data-placement={placement}
    >
      {!playing && (
        <>
          <header className="duel-instruction-head">
            <span className="duel-instruction-eyebrow">
              <SparkIcon size={12} />
              <span>
                {stepNumber && totalSteps
                  ? t('onboarding.stepCounter', { current: stepNumber, total: totalSteps })
                  : t('onboarding.freePracticeTag')}
              </span>
            </span>
            {kindTag && (
              <span className={`duel-instruction-kind${instructingAction ? ' tone-action' : ''}`}>
                {kindTag}
              </span>
            )}
          </header>

          <div className="duel-instruction-copy">
            <h2 id="duel-instruction-heading" tabIndex={-1} ref={headingRef}>{heading}</h2>
            <p id="duel-instruction-description">{explanation}</p>
            {incorrect && onQuizAnswer && (
              <p role="status" className="duel-instruction-feedback">
                <AlertIcon size={14} />
                <span>{t('onboarding.guide.quizRetry')}</span>
              </p>
            )}
            {id === 'codex' && codexVisited && (
              <p role="status" className="duel-instruction-confirm">
                <CheckIcon size={13} />
                <span>{t('onboarding.codexVisitedConfirm')}</span>
              </p>
            )}
            {error && (
              <p role="alert" className="duel-instruction-error">
                <AlertIcon size={14} />
                <span>{error}</span>
              </p>
            )}
          </div>

          {onQuizAnswer ? (
            <div
              className="duel-instruction-actions duel-quiz-options"
              role="group"
              aria-labelledby="duel-instruction-heading"
            >
              <button
                type="button"
                className={`btn btn-secondary duel-quiz-btn${incorrect ? ' is-retry' : ''}`}
                onClick={() => {
                  arcaneAudio.play('ui_cancel', { volume: 0.55 });
                  setIncorrect(true);
                }}
              >
                <QuizCardGraphic kind="pair" />
                <span>{t('onboarding.guide.quizPair')}</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary duel-quiz-btn"
                onClick={() => {
                  arcaneAudio.play('ui_select', { volume: 0.78 });
                  setIncorrect(false);
                  onQuizAnswer();
                }}
              >
                <QuizCardGraphic kind="three" />
                <span>{t('onboarding.guide.quizThree')}</span>
              </button>
            </div>
          ) : onNext ? (
            <div className="duel-instruction-footer">
              {id === 'codex' && onOpenCodex && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    arcaneAudio.play('ui_click', { volume: 0.6 });
                    onOpenCodex();
                  }}
                >
                  <CodexIcon size={13} />
                  <span>{t('onboarding.openCodexNow')}</span>
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary btn-sm duel-instruction-next"
                onClick={() => {
                  arcaneAudio.play('ui_click', { volume: 0.6 });
                  onNext();
                }}
              >
                <span>{t('onboarding.guide.next')}</span>
                <ChevronsRightIcon size={14} />
              </button>
            </div>
          ) : selectingTarget && onCancelTarget ? (
            <div className="duel-instruction-footer">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  arcaneAudio.play('ui_cancel', { volume: 0.6 });
                  onCancelTarget();
                }}
              >
                <CloseIcon size={12} />
                <span>{t('table.cancel')}</span>
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
