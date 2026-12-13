import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, TYPE } from '@formatjs/icu-messageformat-parser';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const localeDirectory = resolve(root, 'src/i18n/catalogs');
const originalLocale = 'pt-BR';
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const locales = Object.keys(readJson(resolve(root, 'src/i18n/locales.json')));
const translationLocales = locales.filter(locale => locale !== originalLocale);
const sourceReviewFile = resolve(root, 'src/i18n/source-review.json');
const inventoryFile = resolve(root, 'src/i18n/legacy-ui.json');
const allowedKey = /^[a-z][A-Za-z0-9_-]*(?:\.[A-Za-z0-9_-]+)+$/;
const diagnostics = [];
const slash = value => value.replaceAll('\\', '/');

function readCatalog(locale) {
  const catalog = new Map();
  const directory = resolve(localeDirectory, locale);
  if (!existsSync(resolve(directory, 'index.ts')) || !existsSync(resolve(directory, 'about.json'))) {
    diagnostics.push(`${locale}: missing application or About catalog entry`);
  }
  for (const file of (existsSync(directory) ? readdirSync(directory) : []).filter(name => name.endsWith('.json')).sort()) {
    const path = resolve(directory, file);
    const source = ts.parseJsonText(path, readFileSync(path, 'utf8'));
    const object = source.statements[0]?.expression;
    if (source.parseDiagnostics.length || !object || !ts.isObjectLiteralExpression(object)) {
      diagnostics.push(`${locale}/${file}: expected a JSON object`);
      continue;
    }
    for (const property of object.properties) {
      if (!ts.isPropertyAssignment(property) || !ts.isStringLiteral(property.name) || !ts.isStringLiteral(property.initializer)) {
        diagnostics.push(`${locale}/${file}: use a string key and a string message`);
        continue;
      }
      const key = property.name.text;
      const message = property.initializer.text;
      if (!allowedKey.test(key) || !message.trim()) diagnostics.push(`${locale}/${file}: invalid or empty message ${key}`);
      if (catalog.has(key)) diagnostics.push(`${locale}/${file}: duplicate key ${key}`);
      catalog.set(key, { file, message, signature: messageSignature(locale, key, message) });
    }
  }
  return catalog;
}

function messageSignature(locale, key, message) {
  const args = new Map();
  function visit(elements) {
    for (const element of elements) {
      if (element.type === TYPE.literal || element.type === TYPE.pound) continue;
      let signature = TYPE[element.type];
      if (element.type === TYPE.select) signature += `:${Object.keys(element.options).sort().join(',')}`;
      if (element.type === TYPE.plural) {
        const exact = Object.keys(element.options).filter(option => option.startsWith('=')).sort();
        signature += `:${element.pluralType}:${element.offset}:${exact.join(',')}`;
        const categories = new Set(new Intl.PluralRules(locale, { type: element.pluralType }).resolvedOptions().pluralCategories);
        for (const option of Object.keys(element.options)) {
          if (!categories.has(option) && !/^=-?\d+(?:\.\d+)?$/.test(option)) diagnostics.push(`${locale}: ${key} has unsupported plural category ${option}`);
        }
      }
      const usages = args.get(element.value) ?? new Set();
      usages.add(signature);
      args.set(element.value, usages);
      if (element.type === TYPE.select || element.type === TYPE.plural) {
        Object.values(element.options).forEach(option => visit(option.value));
      }
    }
  }
  try {
    visit(parse(message, { ignoreTag: true, requiresOtherClause: true }));
  } catch (error) {
    diagnostics.push(`${locale}: ${key} is invalid ICU (${error.message})`);
  }
  return JSON.stringify([...args].sort(([a], [b]) => a.localeCompare(b)).map(([name, types]) => [name, [...types].sort()]));
}

function readInventory(catalog) {
  const findings = {};
  const userAttributes = new Set(['alt', 'aria-description', 'aria-label', 'aria-valuetext', 'placeholder', 'title',
    'badgeText', 'continueMatchLabel', 'extraNote', 'targetHint']);
  const files = readdirSync(resolve(root, 'src'), { recursive: true }).filter(file => /\.tsx?$/.test(file));
  const looksLikeCopy = value => /\p{L}/u.test(value.replace(/&[a-z]+;/gi, ''))
    && !/^(?:Arcane Poker|ARCANE|POKER|LAB|PPO|CSS|RL|AI|IA)$/i.test(value)
    && !/^(?:[IVXLCDM]{1,5}|P\d+(?:\.\d+)*[A-Z]?)$/.test(value);
  for (const file of files) {
    const path = slash(file);
    const source = ts.createSourceFile(path, readFileSync(resolve(root, 'src', file), 'utf8'), ts.ScriptTarget.Latest, true);
    const collect = (text, node) => {
      const literal = text.replace(/\s+/g, ' ').trim();
      if (!looksLikeCopy(literal)) return;
      const entries = findings[path] ??= {};
      const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
      (entries[literal] ??= []).push(line);
    };
    const collectExpression = expression => {
      if (!expression) return;
      if (ts.isStringLiteralLike(expression)) collect(expression.text, expression);
      if (ts.isTemplateExpression(expression)) collect(expression.head.text + expression.templateSpans.map(span => `{…}${span.literal.text}`).join(''), expression);
      if (ts.isParenthesizedExpression(expression)) collectExpression(expression.expression);
      if (ts.isConditionalExpression(expression)) {
        collectExpression(expression.whenTrue);
        collectExpression(expression.whenFalse);
      }
      if (ts.isBinaryExpression(expression)) {
        if ([ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.PlusToken].includes(expression.operatorToken.kind)) collectExpression(expression.left);
        if ([ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.PlusToken].includes(expression.operatorToken.kind)) collectExpression(expression.right);
      }
    };
    function checkKey(node) {
      if (node && ts.isStringLiteralLike(node)) {
        const entry = catalog.get(node.text);
        if (!entry) diagnostics.push(`src/${path}: unknown translation key ${node.text}`);
        else if (entry.file === 'about.json') diagnostics.push(`src/${path}: About key ${node.text} is outside the game catalog`);
        else if (entry.file === 'feedback.json' && path !== 'feedback.ts') diagnostics.push(`src/${path}: Feedback key ${node.text} is outside the game catalog`);
      }
      if (node && ts.isConditionalExpression(node)) {
        checkKey(node.whenTrue);
        checkKey(node.whenFalse);
      }
    }
    function visit(node) {
      if (ts.isJsxText(node)) collect(node.text, node);
      if (ts.isJsxExpression(node) && !ts.isJsxAttribute(node.parent)) collectExpression(node.expression);
      if (ts.isJsxAttribute(node) && userAttributes.has(node.name.getText(source))) {
        const value = node.initializer;
        if (value && ts.isStringLiteral(value)) collect(value.text, value);
        if (value && ts.isJsxExpression(value)) collectExpression(value.expression);
      }
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 't') {
        checkKey(node.arguments[0]);
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  return findings;
}

const base = readCatalog(originalLocale);
for (const entry of readdirSync(localeDirectory, { withFileTypes: true })) {
  if (entry.isDirectory() && !locales.includes(entry.name)) diagnostics.push(`${entry.name}: catalog locale not registered`);
}
for (const [file, domain] of [['about.html', 'about'], ['vite.config.ts', 'about'], ['feedback.html', 'feedback']]) {
  for (const [, key] of readFileSync(resolve(root, file), 'utf8').matchAll(/data-i18n="([^"]+)"/g)) {
    if (base.get(key)?.file !== `${domain}.json`) diagnostics.push(`${file}: missing ${domain} key ${key}`);
  }
}
const published = Object.fromEntries(translationLocales.map(locale => [locale, readCatalog(locale)]));
for (const [locale, catalog] of Object.entries(published)) {
  for (const [key, original] of base) {
    const item = catalog.get(key);
    if (!item) diagnostics.push(`${locale}: missing ${key}`);
    else if (item.file !== original.file || item.signature !== original.signature) diagnostics.push(`${locale}: ${key} has a different domain or ICU argument contract`);
  }
  for (const key of catalog.keys()) {
    if (!base.has(key)) diagnostics.push(`${locale}: unknown ${key}`);
  }
}

const inventory = readInventory(base);
if (process.argv.includes('--inventory')) {
  const input = process.argv[process.argv.indexOf('--inventory') + 1] ?? '';
  for (const [file, entries] of Object.entries(inventory)) {
    if (!file.includes(input)) continue;
    console.log(file);
    for (const [message, lines] of Object.entries(entries)) console.log(`  ${lines.join(', ')} ${message}`);
  }
  process.exit(0);
}

const signature = message => createHash('sha256').update(message).digest('hex').slice(0, 24);
const sorted = entries => Object.fromEntries(Object.entries(entries).sort(([a], [b]) => a.localeCompare(b)));
const reviewed = readJson(sourceReviewFile);
const reviewFlag = process.argv.indexOf('--review');
if (reviewFlag >= 0) {
  const [locale, ...keys] = process.argv.slice(reviewFlag + 1);
  if (!published[locale] || keys.length === 0) throw new Error('Usage: --review <locale> <key> [<key> ...]');
  for (const key of keys) {
    const original = base.get(key);
    const translation = published[locale].get(key);
    if (!original || !translation || original.file !== translation.file || original.signature !== translation.signature) {
      throw new Error(`Missing or incompatible source or translation: ${key}`);
    }
    (reviewed[locale] ??= {})[key] = signature(original.message);
  }
  reviewed[locale] = sorted(reviewed[locale]);
}

for (const [locale, catalog] of Object.entries(published)) {
  const fingerprints = reviewed[locale] ?? {};
  for (const key of catalog.keys()) {
    const message = base.get(key)?.message;
    if (message && fingerprints[key] !== signature(message)) diagnostics.push(`${locale}: review the translation of ${key} against the current source`);
  }
  for (const key of Object.keys(fingerprints)) {
    if (!catalog.has(key)) diagnostics.push(`${locale}: remove obsolete review for ${key}`);
  }
}

const legacy = readJson(inventoryFile);
for (const [file, entries] of Object.entries(inventory)) {
  for (const [message, lines] of Object.entries(entries)) {
    if (lines.length > (legacy[file]?.[message] ?? 0)) diagnostics.push(`src/${file}:${lines.join(',')}: hardcoded UI text ${JSON.stringify(message)}`);
  }
}
for (const [file, entries] of Object.entries(legacy)) {
  for (const [message, count] of Object.entries(entries)) {
    if ((inventory[file]?.[message]?.length ?? 0) < count) diagnostics.push(`src/${file}: remove obsolete legacy exception ${JSON.stringify(message)}`);
  }
}

if (reviewFlag >= 0) writeFileSync(sourceReviewFile, JSON.stringify(reviewed, null, 2) + '\n');
if (diagnostics.length) {
  console.error(diagnostics.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`${base.size} messages checked in ${translationLocales.length + 1} locales; displayed literals match ${relative(root, inventoryFile)}.`);
}
