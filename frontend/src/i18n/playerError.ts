import type { MessageParams, Translate } from './index';

export class PlayerMessageError extends Error {
  constructor(readonly messageKey: string, readonly messageParams?: MessageParams, options?: ErrorOptions & { legacyMessage?: string }) {
    super(options?.legacyMessage ?? messageKey, options);
  }
}

export function translatePlayerError(t: Translate, failure: unknown, fallbackKey = 'app.error'): string {
  if (failure instanceof PlayerMessageError) {
    return t(failure.messageKey, failure.messageParams, t(fallbackKey));
  }
  return t(fallbackKey);
}
