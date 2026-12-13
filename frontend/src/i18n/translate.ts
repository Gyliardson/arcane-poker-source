import { parse, TYPE, type MessageFormatElement } from '@formatjs/icu-messageformat-parser';
import { IntlMessageFormat } from 'intl-messageformat';
import { fallbackLocale, localeDefinitions, type DisplayLocale, type Locale } from './locale';

export type Catalog = Record<string, string>;
export type MessageParams = Record<string, string | number | boolean | null>;
export type Translate = (key: string, params?: MessageParams, legacyFallback?: string) => string;

const accent: Record<string, string> = { a: 'á', e: 'ë', i: 'ï', o: 'ô', u: 'ü', A: 'Á', E: 'Ë', I: 'Ï', O: 'Ô', U: 'Ü' };

function expand(elements: MessageFormatElement[]): MessageFormatElement[] {
  return elements.map(element => {
    if (element.type === TYPE.literal) {
      return { ...element, value: element.value.replace(/[aeiou]/gi, (letter, offset) => accent[letter].repeat(offset % 3 === 0 ? 2 : 1)) };
    }
    if (element.type === TYPE.plural || element.type === TYPE.select) {
      return { ...element, options: Object.fromEntries(Object.entries(element.options).map(([key, option]) =>
        [key, { value: expand(option.value) }])) };
    }
    return element;
  });
}

export function createTranslator(
  locale: DisplayLocale, catalog: Catalog, fallback?: Catalog, requestFallback?: () => void,
): Translate {
  const cache = new Map<string, IntlMessageFormat>();
  const format = (message: string, language: Locale, params: MessageParams, pseudo = false) => {
    const key = `${language}:${pseudo}:${message}`;
    let compiled = cache.get(key);
    if (!compiled) {
      const ast = parse(message, { ignoreTag: true });
      compiled = new IntlMessageFormat(pseudo ? expand(ast) : ast, language);
      cache.set(key, compiled);
    }
    const formatted = compiled.format(params);
    const result = Array.isArray(formatted) ? formatted.join('') : String(formatted);
    return pseudo ? `⟦${result}⟧` : result;
  };
  return (key, params = {}, legacyFallback) => {
    const translated = Object.hasOwn(catalog, key) ? catalog[key] : undefined;
    const original = fallback && Object.hasOwn(fallback, key) ? fallback[key] : undefined;
    if (translated) {
      try {
        return format(translated, locale === 'en-XA' ? 'pt-BR' : locale, params, locale === 'en-XA');
      } catch {
        // A server response from a different release can use different parameters.
      }
    }
    if (original && (locale !== fallbackLocale || original !== translated)) {
      try {
        return format(original, fallbackLocale, params);
      } catch {
        // Preserve the public legacy message when the catalog cannot format it.
      }
    }
    if (!fallback) requestFallback?.();
    return legacyFallback ?? localeDefinitions[fallbackLocale].missingText;
  };
}
