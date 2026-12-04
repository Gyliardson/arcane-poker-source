import { useI18n } from '../i18n';

export function ConnectionErrorPanel({ message, onRetry, onBack, isolated = false }: {
  message: string;
  onRetry: () => void;
  onBack?: () => void;
  isolated?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className="menu-screen" data-testid="connection-error">
      <div className="pixel-panel">
        <p role="alert">{isolated ? message : t('app.localRecovery', { message })}</p>
        <button type="button" className="btn btn-primary" onClick={onRetry}>{t('app.retry')}</button>
        {onBack && <button type="button" className="btn btn-secondary" onClick={onBack}>{t('app.backToMenu')}</button>}
      </div>
    </div>
  );
}
