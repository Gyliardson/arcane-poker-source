import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/cinzel/800.css';
import '@fontsource/crimson-pro/500.css';
import '@fontsource/crimson-pro/600.css';
import '@fontsource/crimson-pro/700.css';
import '@fontsource/crimson-pro/800.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/700.css';
import '@fontsource/im-fell-english/latin-400.css';
import '@fontsource/im-fell-english/latin-400-italic.css';
import '@fontsource/im-fell-english-sc/latin-400.css';
import '@fontsource/alfa-slab-one/latin-400.css';
import App from './App';
import { webBuild } from './api/webAuth';
import { InstitutionalGate } from './institutional/acceptance';
import { ConnectionErrorPanel } from './components/ConnectionErrorPanel';
import { getInitialLanguage, I18nProvider } from './i18n';
import startup from './i18n/catalogs/en/app.json';
import { readLocalePreference } from './i18n/locale';
import './styles/tokens.css';
import './styles/animations.css';
import './styles/base.css';
import './styles/cards.css';
import './styles/screens.css';
import './styles/map.css';
import './styles/overhaul.css';
import './styles/portalMenu.css';
import './styles/consolidation.css';
import './styles/visualHarmony.css';

const root = ReactDOM.createRoot(document.getElementById('root')!);
void getInitialLanguage().then(initial => {
  root.render(
    <React.StrictMode>
      <I18nProvider initial={initial}>
        {webBuild ? <InstitutionalGate><App /></InstitutionalGate> : <App />}
      </I18nProvider>
    </React.StrictMode>
  );
}, () => {
  root.render(
    <I18nProvider initial={{ locale: 'en', catalog: startup, preference: readLocalePreference(), languageFailed: true }}>
      <ConnectionErrorPanel message={startup['app.languageStartFailed']} onRetry={() => location.reload()} />
    </I18nProvider>,
  );
});
