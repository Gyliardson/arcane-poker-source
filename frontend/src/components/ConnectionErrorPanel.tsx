import { HUD_SPRITES } from '../assets/pixelAssets';
import { useI18n } from '../i18n';
import { AlertIcon } from './ArcaneIcons';

export function ConnectionErrorPanel({ message, onRetry, onBack }: {
  message: string;
  onRetry: () => void;
  onBack?: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="menu-screen vh-threshold-screen" data-testid="connection-error">
      <div className="pixel-panel vh-threshold-panel vh-brass-clasp">
        <div className="vh-threshold-crest" aria-hidden="true">
          <img src={HUD_SPRITES.candleArcane} width={36} height={104} alt="" className="pixel-art" />
          <span className="vh-threshold-alert-badge"><AlertIcon size={14} /></span>
        </div>
        <p role="alert" className="vh-threshold-msg">{message}</p>
        <div className="vh-threshold-actions">
          <button type="button" className="btn btn-primary" onClick={onRetry}>{t('app.retry')}</button>
          {onBack && <button type="button" className="btn btn-secondary" onClick={onBack}>{t('app.backToMenu')}</button>}
        </div>
      </div>
    </div>
  );
}
