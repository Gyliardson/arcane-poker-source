interface Turnstile {
  render(element: HTMLElement, options: {
    sitekey: string;
    language: string;
    theme: 'dark';
    size?: 'normal' | 'compact';
    callback: (token: string) => void;
    'error-callback': () => void;
    'expired-callback': () => void;
  }): string;
  remove(id: string): void;
  reset(id: string): void;
}

let loadingWidget: Promise<Turnstile> | undefined;

export function loadWidget() {
  return loadingWidget ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      script.remove();
      reject(new Error('Turnstile unavailable'));
    };
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.onload = () => {
      const widget = (window as Window & { turnstile?: Turnstile }).turnstile;
      if (widget) resolve(widget);
      else fail();
    };
    script.onerror = fail;
    document.head.appendChild(script);
  }).catch((error) => {
    loadingWidget = undefined;
    throw error;
  });
}

export function widgetLocale(locale: string) {
  return locale === 'es-419' ? 'es' : locale === 'en' ? 'en' : 'pt-br';
}
