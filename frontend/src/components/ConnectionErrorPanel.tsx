export function ConnectionErrorPanel({ message, onRetry, onBack, isolated = false }: {
  message: string;
  onRetry: () => void;
  onBack?: () => void;
  isolated?: boolean;
}) {
  return (
    <div className="menu-screen" data-testid="connection-error">
      <div className="pixel-panel">
        <p role="alert">{message}{!isolated && ' Verifique se o servidor está aberto e tente novamente.'}</p>
        <button type="button" className="btn btn-primary" onClick={onRetry}>Tentar novamente</button>
        {onBack && <button type="button" className="btn btn-secondary" onClick={onBack}>Voltar ao menu</button>}
      </div>
    </div>
  );
}
