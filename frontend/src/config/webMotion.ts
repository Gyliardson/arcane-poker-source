const key = 'arcane_poker_web_reduced_motion';

export function readWebReducedMotion(): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

export function rememberWebReducedMotion(reduced: boolean): void {
  try {
    localStorage.setItem(key, reduced ? '1' : '0');
  } catch {
    // Standalone pages also honor the operating system preference.
  }
}
