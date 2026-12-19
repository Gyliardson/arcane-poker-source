import '@fontsource/cinzel/700.css';
import '@fontsource/crimson-pro/500.css';
import '@fontsource/crimson-pro/600.css';
import '@fontsource/crimson-pro/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/jetbrains-mono/500.css';
import './styles/tokens.css';
import './styles/webFeedback.css';
import { feedbackSession, startFeedbackVisitor, turnstileSiteKey } from './api/webAuth';
import { loadWidget, widgetLocale } from './api/turnstile';
import { readWebReducedMotion } from './config/webMotion';
import english from './i18n/catalogs/en/feedback.json';
import { loadLanguage, readLocalePreference, type Locale } from './i18n/locale';
import { PlayerMessageError } from './i18n/playerError';
import { createTranslator, type Catalog, type MessageParams, type Translate } from './i18n/translate';

const translations = import.meta.glob<Catalog>(
  ['./i18n/catalogs/*/feedback.json', '!./i18n/catalogs/en/feedback.json'], { import: 'default' },
);
const categories = ['bug', 'suggestion', 'opinion'];
const surfaces = ['portal', 'account', 'about', 'journey', 'duel', 'other'];
const fields = ['category', 'title', 'message', 'surface', 'contact_email'] as const;
type Field = typeof fields[number];
type ResultKind = 'none' | 'sending' | 'unavailable' | 'rate' | 'uncertain' | 'error';
const statusPresentation: Record<string, { kind: ResultKind; heading?: string }> = {
  'feedback.working': { kind: 'sending' },
  'feedback.sending': { kind: 'sending' },
  'feedback.unavailable': { kind: 'unavailable', heading: 'feedback.unavailableTitle' },
  'feedback.rate': { kind: 'rate', heading: 'feedback.rateTitle' },
  'feedback.rateSeconds': { kind: 'rate', heading: 'feedback.rateTitle' },
  'feedback.unknown': { kind: 'uncertain', heading: 'feedback.uncertainTitle' },
  'feedback.sessionChangedUnknown': { kind: 'uncertain', heading: 'feedback.uncertainTitle' },
  'feedback.possibleDuplicate': { kind: 'uncertain' },
};
type Identity = NonNullable<Awaited<ReturnType<typeof feedbackSession>>>;
type Draft = {
  category: string; title: string; message: string; locale: Locale;
  surface?: string; contact_email?: string;
  transfer_version?: string; transfer_consent?: true; adult_declared?: true;
};
type Attempt = {
  body: Draft & { submission_id: string };
  owner: string;
  rejected?: Identity;
  uncertain: boolean;
};

const emailPattern = /^[A-Za-z0-9!#$%&'*+/=?^`_{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^`_{|}~-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;
const transferVersion = 'feedback-transfer-v2';
const requireTransferConsent = location.origin === 'https://arcanepoker.pages.dev';
const receiptPattern = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/;

function normalizedText(raw: string, points: number, bytes: number, multiline = false) {
  if (raw.length > points * 4) return;
  const value = raw.normalize('NFC').replace(/\r\n?/g, '\n');
  const controls = multiline ? value.replace(/[\n\t]/g, '') : value;
  if (/[\p{Cc}\p{Cs}]/u.test(controls) || (!multiline && /[\u2028\u2029]/.test(value))) return;
  const text = value.trim();
  if (text && [...text].length <= points && new TextEncoder().encode(text).length <= bytes) return text;
}

async function request(path: string, attempt?: Attempt, token?: string) {
  return fetch(path, {
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
    ...(attempt && token && {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(attempt.body),
    }),
  });
}

async function responseJson(response: Response): Promise<Record<string, unknown>> {
  const value: unknown = await response.json().catch(() => null);
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
}

function setupFeedback(t: Translate, locale: Locale) {
  const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const form = element<HTMLFormElement>('feedback-form');
  const altar = element('feedback-altar');
  const types = element<HTMLFieldSetElement>('feedback-types');
  const radios = [...types.querySelectorAll<HTMLInputElement>('input[name="category"]')];
  const fieldset = element<HTMLFieldSetElement>('feedback-fields');
  const send = element<HTMLButtonElement>('feedback-send');
  const transfer = element<HTMLFieldSetElement>('feedback-transfer');
  const consent = element<HTMLInputElement>('feedback-transfer-consent');
  const legacyAge = element('feedback-legacy-age');
  const adult = element<HTMLInputElement>('feedback-adult-declared');
  element<HTMLAnchorElement>('feedback-transfer-notice').href = `/feedback-privacy#${locale}`;
  const newAttempt = element<HTMLButtonElement>('feedback-new-attempt');
  const verify = element<HTMLButtonElement>('feedback-verify');
  const retryWidget = element<HTMLButtonElement>('feedback-retry-widget');
  const cancel = element<HTMLButtonElement>('feedback-cancel');
  const verification = element('feedback-verification');
  const widgetSlot = element('feedback-widget');
  const result = element('feedback-result');
  const resultHeading = element('feedback-result-heading');
  const resultMessage = element('feedback-result-message');
  const alertIcon = result.querySelector('.feedback-alert-icon')!;
  const pulse = result.querySelector('.feedback-pulse-dot')!;
  const optional = element('feedback-optional');
  const optionalToggle = element<HTMLButtonElement>('feedback-optional-toggle');
  const receiptPanel = element('feedback-receipt');
  const receiptCode = element('feedback-receipt-code');
  const copy = element<HTMLButtonElement>('feedback-copy');
  const number = new Intl.NumberFormat(locale);
  const encoder = new TextEncoder();
  const input = (name: Exclude<Field, 'category'>) =>
    element<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(`feedback-${name}`);
  const target = (name: Field) => name === 'category' ? element('feedback-category') : input(name);
  const selectedCategory = () => radios.find(radio => radio.checked);
  const source = new URLSearchParams(location.search).get('from');
  const showContact = import.meta.env.VITE_FEEDBACK_CONTACT_ENABLED === '1';
  element('feedback-contact').hidden = !showContact;
  if (source && surfaces.includes(source)) input('surface').value = source;

  let attempt: Attempt | undefined;
  let guestDraft: Draft | undefined;
  let token = '';
  let busy = false;
  let retryWithoutPost = false;
  let checkTransferOnRetry = false;
  let restoreField: Field | undefined;
  let resultKey: string | undefined;
  let widgetRevision = 0;
  let removeWidget: (() => void) | undefined;

  function refreshAltar() {
    const kind = result.dataset.kind;
    altar.dataset.tone = !receiptPanel.hidden ? 'confirmed'
      : kind === 'rate' || kind === 'uncertain' ? 'unavailable'
      : kind && kind !== 'none' ? kind : selectedCategory()?.value || 'neutral';
  }

  function show(key?: string, params?: MessageParams) {
    resultKey = key;
    const { kind, heading } = key ? statusPresentation[key] ?? { kind: 'error' } : { kind: 'none' };
    result.dataset.kind = kind;
    const waiting = kind === 'sending';
    result.className = `feedback-result ${waiting ? 'feedback-busy-bar' : kind === 'none' ? '' : `feedback-alert feedback-alert--${kind}`}`;
    alertIcon.toggleAttribute('hidden', waiting || kind === 'none');
    pulse.toggleAttribute('hidden', !waiting);
    resultHeading.hidden = !heading;
    resultHeading.textContent = heading ? t(heading) : '';
    resultMessage.textContent = key ? t(key, params) : '';
    refreshAltar();
  }

  function setOptional(open: boolean) {
    optional.hidden = !open;
    optionalToggle.setAttribute('aria-expanded', String(open));
  }

  function focusField(name: Field) {
    if (name === 'surface' || name === 'contact_email') setOptional(true);
    const focusTarget = name === 'category' ? selectedCategory() ?? radios[0] : input(name);
    focusTarget.focus();
  }

  function updateDraftPresentation() {
    const category = selectedCategory()?.value;
    const caption = element('feedback-category-caption');
    caption.hidden = !category;
    caption.textContent = category ? t(`feedback.desc.${category}`) : '';
    const surface = input('surface').value;
    const summary = element('feedback-surface-summary');
    summary.hidden = !surface;
    summary.textContent = surface ? t(`feedback.${surface}`) : '';
    for (const [name, maxPoints, maxBytes] of [['title', 100, 400], ['message', 2000, 4000]] as const) {
      const raw = input(name).value.normalize('NFC').replace(/\r\n?/g, '\n').trim();
      const points = [...raw].length;
      const counter = element(`feedback-${name}-count`);
      counter.textContent = `${number.format(points)}/${number.format(maxPoints)}`;
      counter.classList.toggle('is-over', points > maxPoints || encoder.encode(raw).length > maxBytes);
    }
    refreshAltar();
  }

  function updateControls() {
    types.disabled = fieldset.disabled = busy || Boolean(attempt || guestDraft);
    transfer.disabled = busy || Boolean(guestDraft || (attempt && !checkTransferOnRetry));
    consent.disabled = Boolean(attempt);
    element('feedback-actions').hidden = Boolean(guestDraft);
    send.disabled = false;
    send.setAttribute('aria-disabled', String(busy || retryWithoutPost));
    send.textContent = attempt ? t('feedback.retry') : t('feedback.send');
    verify.disabled = busy || !token;
    cancel.disabled = busy;
    retryWidget.disabled = busy;
    newAttempt.hidden = !attempt || busy;
    newAttempt.textContent = attempt?.uncertain ? t('feedback.newAttempt') : t('feedback.startNew');
  }

  function showCopied(copied: boolean) {
    copy.querySelector('.feedback-copy-icon')!.toggleAttribute('hidden', copied);
    copy.querySelector('.feedback-copied-icon')!.toggleAttribute('hidden', !copied);
    element('feedback-copy-label').textContent = t(copied ? 'feedback.copiedReceipt' : 'feedback.copyReceipt');
  }

  function showReceipt(id: string) {
    form.reset();
    transfer.hidden = true;
    updateDraftPresentation();
    receiptCode.textContent = id;
    receiptPanel.hidden = false;
    form.hidden = true;
    showCopied(false);
    show();
    receiptPanel.focus();
  }

  function fieldError(name: Field, key?: string) {
    const feedback = element(`feedback-${name}-error`);
    feedback.textContent = key ? t(key) : '';
    feedback.hidden = !key;
    if (key) target(name).setAttribute('aria-invalid', 'true');
    else target(name).removeAttribute('aria-invalid');
  }

  function readDraft(): Draft | undefined {
    for (const name of fields) fieldError(name);
    const category = selectedCategory()?.value ?? '';
    const title = normalizedText(input('title').value, 100, 400);
    const message = normalizedText(input('message').value, 2000, 4000, true);
    const surface = input('surface').value;
    const address = showContact ? input('contact_email').value.trim() : '';
    const invalid: Partial<Record<Field, boolean>> = {
      category: !categories.includes(category),
      title: !title,
      message: !message,
      surface: Boolean(surface && !surfaces.includes(surface)),
      contact_email: Boolean(address && (address.length > 254 || address.split('@')[0].length > 64 || !emailPattern.test(address))),
    };
    const failed = fields.filter(name => invalid[name]);
    if (failed.length || !title || !message) {
      for (const name of failed) fieldError(name, `feedback.field.${name}`);
      if (failed[0]) focusField(failed[0]);
      show('feedback.invalid');
      return;
    }
    return {
      category, title, message, locale,
      ...(surface && { surface }), ...(address && { contact_email: address }),
    };
  }

  function clearWidget() {
    widgetRevision += 1;
    token = '';
    removeWidget?.();
    removeWidget = undefined;
  }

  function resetGuest() {
    clearWidget();
    guestDraft = undefined;
    verification.hidden = true;
  }

  async function challenge() {
    clearWidget();
    const current = widgetRevision;
    retryWidget.hidden = true;
    updateControls();
    const unavailable = (key: string) => {
      if (current !== widgetRevision) return;
      token = '';
      retryWidget.hidden = false;
      show(key);
      updateControls();
    };
    try {
      if (!turnstileSiteKey) throw new Error();
      const widget = await loadWidget();
      if (current !== widgetRevision) return;
      const id = widget.render(widgetSlot, {
        sitekey: turnstileSiteKey, language: widgetLocale(locale), theme: 'dark', size: 'compact',
        callback: (value) => {
          if (current !== widgetRevision) return;
          token = value;
          retryWidget.hidden = true;
          show();
          updateControls();
        },
        'error-callback': () => unavailable('feedback.verificationFailed'),
        'expired-callback': () => unavailable('feedback.verificationExpired'),
      });
      removeWidget = () => widget.remove(id);
    } catch {
      unavailable('feedback.verificationFailed');
    }
  }

  function limited(response: Response) {
    const retry = response.headers.get('Retry-After') ?? '';
    if (/^\d{1,5}$/.test(retry) && Number(retry) > 0) show('feedback.rateSeconds', { seconds: Number(retry) });
    else show('feedback.rate');
  }

  async function submit(identity: Identity, draft?: Draft) {
    if (!attempt && draft) attempt = { body: { ...draft, submission_id: crypto.randomUUID() }, owner: identity.owner, uncertain: false };
    if (!attempt) return;
    if (identity.owner !== attempt.owner) {
      show(attempt.uncertain ? 'feedback.sessionChangedUnknown' : 'feedback.sessionChanged');
      return;
    }
    const current = attempt;
    show('feedback.sending');
    try {
      const response = await request('/api/feedback', current, identity.token);
      if (response.status === 429) {
        limited(response);
        return;
      }
      if (response.status === 401) {
        current.rejected = identity;
        show('feedback.sessionRejected');
        return;
      }
      if (response.status === 404 || response.status === 403 || response.status === 405) {
        if (!current.uncertain) attempt = undefined;
        show(current.uncertain ? 'feedback.unknown' : 'feedback.unavailable');
        return;
      }
      if (response.status === 409) {
        retryWithoutPost = true;
        show(current.uncertain ? 'feedback.sessionChangedUnknown' : 'feedback.conflict');
        return;
      }
      const data = await responseJson(response);
      const field = (data.message_params as { field?: unknown } | undefined)?.field;
      if (response.status === 422 && field === 'transfer_consent'
          && current.body.transfer_version === transferVersion && !current.body.adult_declared) {
        // A rollback may require the original declaration. Keep the attempt and
        // negotiate on the next explicit retry, even if the response was lost.
        checkTransferOnRetry = true;
        show(current.uncertain ? 'feedback.unknown' : 'feedback.transferChanged');
        return;
      }
      if ([413, 415, 422].includes(response.status) && !current.uncertain) {
        attempt = undefined;
        if (field === 'transfer_consent') {
          consent.checked = false;
          transfer.hidden = true;
          show('feedback.transferChanged');
          return;
        }
        if (fields.includes(field as Field)) {
          const invalid = field as Field;
          fieldError(invalid, `feedback.field.${invalid}`);
          restoreField = invalid;
        }
        show(response.status === 413 ? 'feedback.tooLarge' : 'feedback.invalid');
        return;
      }
      const receipt = data.receipt_id;
      if (![200, 201].includes(response.status) || typeof receipt !== 'string' || !receiptPattern.test(receipt)) {
        throw new Error();
      }
      attempt = undefined;
      showReceipt(receipt);
    } catch {
      current.uncertain = true;
      show('feedback.unknown');
    }
  }

  async function startSend() {
    if (busy || guestDraft || retryWithoutPost || !receiptPanel.hidden) return;
    const draft = attempt ? undefined : readDraft();
    if (!draft && !attempt) return;
    if (draft && !transfer.hidden && !consent.checked) {
      show('feedback.transferRequired');
      consent.focus();
      return;
    }
    if (draft && !transfer.hidden && !legacyAge.hidden && !adult.checked) {
      adult.focus();
      return;
    }
    busy = true;
    updateControls();
    show('feedback.working');
    try {
      if (draft || checkTransferOnRetry) {
        const readiness = await request(`/api/feedback/status?transfer=${transferVersion}&capabilities=1`).catch(() => null);
        if (!readiness) return show('feedback.unavailable');
        if (readiness.status === 429) return limited(readiness);
        const status = await responseJson(readiness);
        if (!readiness.ok || typeof status.contact_enabled !== 'boolean') return show('feedback.unavailable');
        if ((requireTransferConsent || checkTransferOnRetry || status.transfer_version !== undefined || !transfer.hidden) &&
            status.transfer_version !== transferVersion) {
          return show('feedback.unavailable');
        }
        if (status.transfer_version === transferVersion) {
          transfer.hidden = false;
          // v0.6.2 returns the version and ignores the capabilities query.
          const needsAdultDeclaration = status.adult_declaration_required !== false;
          legacyAge.hidden = !needsAdultDeclaration;
          const missing = draft && !consent.checked ? consent
            : needsAdultDeclaration && !adult.checked ? adult : undefined;
          if (missing) {
            if (draft) show();
            else show(attempt?.uncertain ? 'feedback.unknown' : 'feedback.transferChanged');
            transfer.disabled = false;
            missing.focus();
            return;
          }
          if (draft) {
            draft.transfer_version = transferVersion;
            draft.transfer_consent = true;
            if (needsAdultDeclaration) draft.adult_declared = true;
          } else if (attempt && needsAdultDeclaration) {
            // This transport field is not part of the persisted report. The
            // owner, UUID, content and transfer consent all stay identical.
            attempt.body = { ...attempt.body, adult_declared: true };
          }
          checkTransferOnRetry = false;
        }
        if (draft?.contact_email && !status.contact_enabled) {
          fieldError('contact_email', 'feedback.field.contactUnavailable');
          restoreField = 'contact_email';
          show('feedback.invalid');
          return;
        }
      }
      const identity = await feedbackSession(attempt?.rejected);
      if (identity) await submit(identity, draft);
      else if (attempt) show(attempt.uncertain ? 'feedback.sessionChangedUnknown' : 'feedback.sessionChanged');
      else if (draft) {
        guestDraft = draft;
        show();
        verification.hidden = false;
        element('feedback-verify-title').focus();
        void challenge();
      }
    } catch {
      show(attempt?.uncertain ? 'feedback.unknown' : 'feedback.accountFailed');
    } finally {
      busy = false;
      updateControls();
      if (restoreField) focusField(restoreField);
      restoreField = undefined;
    }
  }

  form.addEventListener('submit', event => { event.preventDefault(); void startSend(); });
  for (const name of fields) target(name).addEventListener('input', () => {
    fieldError(name);
    consent.checked = adult.checked = false;
    if ((resultKey === 'feedback.invalid' || resultKey === 'feedback.tooLarge') &&
        fields.every(field => !target(field).hasAttribute('aria-invalid'))) show();
    updateDraftPresentation();
  });
  optionalToggle.addEventListener('click', () => setOptional(optional.hidden));
  copy.addEventListener('click', async () => {
    const id = receiptCode.textContent;
    if (!id || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(id);
      if (id === receiptCode.textContent) showCopied(true);
    } catch {
      // The reference remains selectable.
    }
  });
  element('feedback-reset').addEventListener('click', () => {
    receiptPanel.hidden = true;
    receiptCode.textContent = '';
    form.hidden = false;
    setOptional(showContact);
    updateDraftPresentation();
    focusField('category');
  });
  retryWidget.addEventListener('click', () => { show(); void challenge(); });
  cancel.addEventListener('click', () => { resetGuest(); show(); updateControls(); send.focus(); });
  newAttempt.addEventListener('click', () => {
    const uncertain = attempt?.uncertain;
    attempt = undefined;
    retryWithoutPost = false;
    checkTransferOnRetry = false;
    consent.checked = adult.checked = false;
    show(uncertain ? 'feedback.possibleDuplicate' : undefined);
    updateControls();
    input('title').focus();
  });
  verify.addEventListener('click', async () => {
    if (!token || !guestDraft || busy) return;
    busy = true;
    const draft = guestDraft;
    const captcha = token;
    updateControls();
    show('feedback.working');
    try {
      const identity = await startFeedbackVisitor(captcha);
      resetGuest();
      await submit(identity, draft);
    } catch (failure) {
      if (failure instanceof PlayerMessageError && failure.messageKey === 'app.sessionChanged') {
        resetGuest();
        show('feedback.accountFailed');
      } else {
        clearWidget();
        retryWidget.hidden = false;
        show('feedback.visitorFailed');
      }
    } finally {
      busy = false;
      updateControls();
      if (restoreField) focusField(restoreField);
      else if (guestDraft) retryWidget.focus();
      else if (receiptPanel.hidden) send.focus();
      restoreField = undefined;
    }
  });
  window.addEventListener('pagehide', resetGuest);
  window.addEventListener('pageshow', updateControls);
  setOptional(Boolean(input('surface').value || showContact));
  updateDraftPresentation();
  updateControls();
}

void loadLanguage(readLocalePreference(), locale => {
  const code = locale === 'en-XA' ? 'pt-BR' : locale;
  return translations[`./i18n/catalogs/${code}/feedback.json`]();
}, () => english).then(({ locale, catalog }) => {
  const applied = locale === 'en-XA' ? 'pt-BR' : locale;
  const t = createTranslator(applied, catalog, english);
  document.documentElement.lang = applied;
  document.querySelector('.feedback-privacy-link')!.setAttribute('href', `/feedback-privacy#${applied}`);
  for (const element of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
    if (element.dataset.i18n) element.textContent = t(element.dataset.i18n);
  }
  for (const field of document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-placeholder]')) {
    if (field.dataset.placeholder) field.placeholder = t(field.dataset.placeholder);
  }
  document.body.classList.toggle('speed-reduced', readWebReducedMotion());
  setupFeedback(t, applied);
}).catch(() => {
  const result = document.getElementById('feedback-result')!;
  result.dataset.kind = 'error';
  result.classList.add('feedback-alert');
  document.getElementById('feedback-result-message')!.textContent = english['feedback.pageError'];
});
