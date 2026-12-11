import type { SnapshotIssue } from '../types/game';
import type { MessageParams, Translate } from './index';

export class PlayerMessageError extends Error {
  constructor(readonly messageKey: string, readonly messageParams?: MessageParams, options?: ErrorOptions & { legacyMessage?: string }) {
    super(options?.legacyMessage ?? messageKey, options);
  }
}

export function snapshotIssueKey(issue: SnapshotIssue): string {
  return issue === 'incompatible_snapshot' ? 'errors.snapshotIncompatible' : 'errors.snapshotCorrupt';
}

export function translateConnectionError(t: Translate, failure: unknown, contextKey: string): string {
  if (failure instanceof PlayerMessageError && failure.messageKey === 'app.connectionError') return t(contextKey);
  return translatePlayerError(t, failure, contextKey);
}

export function translatePlayerError(t: Translate, failure: unknown, fallbackKey = 'app.error'): string {
  if (failure instanceof PlayerMessageError) {
    return t(failure.messageKey, failure.messageParams, t(fallbackKey));
  }
  return t(fallbackKey);
}
