import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { arcaneAudio } from '../../audio/AudioEngine';
import { useI18n } from '../../i18n';
import { CHAMBER_GUIDES, type ChamberLessonId } from '../../onboarding/chamberGuide';
import { ChevronLeftIcon, ChevronsRightIcon, SparkIcon } from '../ArcaneIcons';

interface Props {
  lesson: ChamberLessonId;
  layoutKey?: string;
  reducedMotion: boolean;
  onDismiss: () => void;
}

interface Connector {
  x1: number;
  y1: number;
  cx: number;
  cy: number;
  x2: number;
  y2: number;
  angle: number;
}

export const ChamberGuideOverlay: React.FC<Props> = ({ lesson, layoutKey, reducedMotion, onDismiss }) => {
  const { t } = useI18n();
  const steps = CHAMBER_GUIDES[lesson];
  const [stepIdx, setStepIdx] = useState(0);
  const cardRef = useRef<HTMLElement | null>(null);
  const [connector, setConnector] = useState<Connector | null>(null);

  useEffect(() => {
    setStepIdx(0);
  }, [lesson]);

  const activeStep = steps[Math.min(stepIdx, steps.length - 1)];
  const total = steps.length;
  const isLast = stepIdx >= total - 1;

  useLayoutEffect(() => {
    let highlightedEl: HTMLElement | null = null;

    const clearHighlight = () => {
      if (highlightedEl) {
        highlightedEl.removeAttribute('data-chamber-highlight');
        highlightedEl = null;
      }
    };

    const measure = () => {
      clearHighlight();
      if (!activeStep) {
        setConnector(null);
        return;
      }
      const target = document.querySelector<HTMLElement>(activeStep.selector);
      const card = cardRef.current;
      if (!target || !card) {
        setConnector(null);
        return;
      }
      highlightedEl = target;
      target.setAttribute('data-chamber-highlight', 'true');

      const cr = card.getBoundingClientRect();
      const tr = target.getBoundingClientRect();
      if (!cr.width || !tr.width || !tr.height) {
        setConnector(null);
        return;
      }
      // Compute clean viewport-relative brass connector from card bottom toward highlighted element top
      const x1 = Math.max(cr.left + 32, Math.min(cr.right - 32, tr.left + tr.width / 2));
      const y1 = cr.bottom;
      const x2 = Math.max(tr.left + 24, Math.min(tr.right - 24, x1));
      const y2 = tr.top - 5;
      const dist = Math.hypot(x2 - x1, y2 - y1);
      // Only draw the brass pointer line when the target is directly below without cutting across panoramic headers
      if (y2 <= y1 + 10 || y2 - y1 > 165 || dist < 14 || y2 > window.innerHeight - 8) {
        setConnector(null);
        return;
      }
      const cx = (x1 + x2) / 2;
      const cy = (y1 + y2) / 2;
      const angle = (Math.atan2(y2 - cy, x2 - cx) * 180) / Math.PI;
      setConnector({ x1, y1, cx, cy, x2, y2, angle });
    };

    const raf = window.requestAnimationFrame(measure);
    const timer = window.setTimeout(measure, 160);
    window.addEventListener('resize', measure, { passive: true });
    window.addEventListener('scroll', measure, { passive: true });
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure);
      clearHighlight();
    };
  }, [activeStep, lesson, stepIdx, layoutKey]);

  if (!activeStep) return null;

  return (
    <>
      <aside
        ref={cardRef}
        className="journey-lesson chamber-guide-card vh-brass-clasp"
        data-testid={`chronicles-lesson-${lesson}`}
        data-chamber-step={stepIdx + 1}
      >
        <div className="journey-lesson-badge" aria-hidden="true">
          <SparkIcon size={15} />
        </div>

        <div className="chamber-guide-content">
          <div className="chamber-guide-meta">
            <span className="chamber-guide-eyebrow">{t('onboarding.chamber.eyebrow')}</span>
            {total > 1 && (
              <span className="chamber-guide-steps">
                <span className="chamber-guide-dots" aria-hidden="true">
                  {steps.map((_, idx) => (
                    <span
                      key={idx}
                      className={`chamber-guide-dot${idx < stepIdx ? ' is-done' : ''}${idx === stepIdx ? ' is-current' : ''}`}
                    />
                  ))}
                </span>
                <span className="tabular-nums">
                  {t('onboarding.chamber.stepCounter', { current: stepIdx + 1, total })}
                </span>
              </span>
            )}
          </div>
          <div className="journey-lesson-copy">
            <strong>{t(activeStep.titleKey)}</strong>
            <p>{t(activeStep.bodyKey)}</p>
          </div>
        </div>

        <div className="chamber-guide-actions">
          {total > 1 && stepIdx > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                arcaneAudio.play('ui_click', { volume: 0.55 });
                setStepIdx((idx) => Math.max(0, idx - 1));
              }}
            >
              <ChevronLeftIcon size={13} />
              <span>{t('onboarding.chamber.prev')}</span>
            </button>
          )}
          {!isLast ? (
            <>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  arcaneAudio.play('ui_click', { volume: 0.6 });
                  setStepIdx((idx) => Math.min(total - 1, idx + 1));
                }}
              >
                <span>{t('onboarding.chamber.next')}</span>
                <ChevronsRightIcon size={13} />
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm journey-lesson-dismiss"
                onClick={() => {
                  arcaneAudio.play('ui_click', { volume: 0.55 });
                  onDismiss();
                }}
              >
                {t('onboarding.dismiss')}
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-sm journey-lesson-dismiss"
              onClick={() => {
                arcaneAudio.play('ui_select', { volume: 0.65 });
                onDismiss();
              }}
            >
              {t('onboarding.dismiss')}
            </button>
          )}
        </div>
      </aside>

      {connector && (
        <svg
          className={`chamber-beacon-svg${reducedMotion ? ' is-reduced' : ''}`}
          aria-hidden="true"
          focusable="false"
        >
          <path
            d={`M ${connector.x1.toFixed(1)} ${connector.y1.toFixed(1)} Q ${connector.cx.toFixed(1)} ${connector.cy.toFixed(1)} ${connector.x2.toFixed(1)} ${connector.y2.toFixed(1)}`}
            className="guide-beacon-glow"
          />
          <path
            d={`M ${connector.x1.toFixed(1)} ${connector.y1.toFixed(1)} Q ${connector.cx.toFixed(1)} ${connector.cy.toFixed(1)} ${connector.x2.toFixed(1)} ${connector.y2.toFixed(1)}`}
            className="guide-beacon-line"
            stroke="#f0cf7b"
          />
          <circle cx={connector.x1} cy={connector.y1} r="3.2" className="guide-beacon-origin" />
          <g transform={`translate(${connector.x2.toFixed(1)}, ${connector.y2.toFixed(1)}) rotate(${connector.angle.toFixed(1)})`}>
            <polygon points="5,0 -3.5,-4.2 -1.2,0 -3.5,4.2" className="guide-beacon-tip" />
          </g>
        </svg>
      )}
    </>
  );
};
