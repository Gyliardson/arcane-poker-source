import { ThresholdCandle } from './candles/ThresholdCandle';
import type { ThresholdState } from './candles/thresholdCandlePaint';
import { useI18n } from '../i18n';
import { readWebReducedMotion } from '../config/webMotion';

interface ConnectionErrorProps {
  message: string;
  onRetry: () => void;
  onBack?: () => void;
}

export function ConnectionErrorPanel(props: ConnectionErrorProps) {
  return <ConnectionThreshold {...props} state="error" motion={readWebReducedMotion() ? 'reduced' : 'normal'} />;
}

export function ConnectionThreshold({ message, onRetry, onBack, state, title, motion }: {
  message: string;
  onRetry?: () => void;
  onBack?: () => void;
  state: ThresholdState;
  title?: string;
  motion?: 'normal' | 'fast' | 'reduced';
}) {
  const { t } = useI18n();
  return (
    <div className="menu-screen vh-threshold-screen" data-testid={state === 'error' ? 'connection-error' : undefined}>
      <div className="pixel-panel vh-threshold-panel vh-brass-clasp">
        <ThresholdCandle state={state} motion={motion} />
        {title && <h1 className="vh-threshold-title">{title}</h1>}
        <p role={state === 'error' ? 'alert' : 'status'} className="vh-threshold-msg">{message}</p>
        {onRetry && (
          <div className="vh-threshold-actions">
            <button type="button" className="btn btn-primary" onClick={onRetry}>{t('app.retry')}</button>
            {onBack && <button type="button" className="btn btn-secondary" onClick={onBack}>{t('app.backToMenu')}</button>}
          </div>
        )}
      </div>
    </div>
  );
}
