import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { parse } from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { INSTITUTIONAL_CONTACT } from './src/institutional/contact';

const apiPort = process.env.ARCANE_API_PORT ?? '8000';

const fontPackages = [
  'alfa-slab-one', 'cinzel', 'crimson-pro', 'im-fell-english', 'im-fell-english-sc', 'inter', 'jetbrains-mono',
];

const faviconFiles = [
  { file: 'favicon.svg', rel: 'icon', type: 'image/svg+xml', sizes: 'any' },
  ...[16, 32, 48, 64].map(size => ({
    file: `favicon-${size}x${size}.png`, rel: 'icon', type: 'image/png', sizes: `${size}x${size}`,
  })),
  { file: 'favicon.ico', rel: 'icon', type: 'image/vnd.microsoft.icon', sizes: '16x16 32x32 48x48 64x64' },
  { file: 'apple-touch-icon.png', rel: 'apple-touch-icon', type: 'image/png', sizes: '180x180' },
];

export default defineConfig(async ({ command, mode }) => {
  const web = mode === 'web';
  const qa = mode === 'qa';
  if (qa && (command !== 'build' || process.env.ARCANE_QA_BUILD !== '1')) {
    throw new Error('Build QA requires the isolated local launcher.');
  }
  const env = loadEnv(mode, process.cwd());
  const webOrigin = env.VITE_WEB_ORIGIN;
  const authOrigin = env.VITE_SUPABASE_URL;
  const stageAnalytics = process.env.ARCANE_TELEMETRY_STAGE_BUILD === '1';
  if (stageAnalytics && (!web || command !== 'build' || webOrigin !== 'https://arcane-staging.example')) {
    throw new Error('Analytics build requires the exact protected staging Pages origin.');
  }
  const turnstileOrigin = env.VITE_TURNSTILE_SITE_KEY ? ' https://challenges.cloudflare.com' : '';
  if (web && (!/^https:\/\/(?:[a-z0-9-]+\.)+pages\.dev$/.test(webOrigin ?? '')
    || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(authOrigin ?? '')
    || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(env.VITE_SUPABASE_PUBLISHABLE_KEY ?? ''))) {
    throw new Error('Web build requires a Pages origin, Supabase project URL and publishable key.');
  }

  const version = async (name: string) => {
    const html = await readFile(new URL(`./${name}.html`, import.meta.url), 'utf8');
    const body = html.match(/<main[^>]*>([\s\S]+)<\/main>/)?.[1];
    if (!body) throw new Error(`Missing institutional document body: ${name}`);
    return createHash('sha256')
      .update(body.replace(/\r\n/g, '\n').replaceAll('__ARCANE_INSTITUTIONAL_CONTACT__', INSTITUTIONAL_CONTACT))
      .digest('hex');
  };
  const [termsVersion, privacyVersion, feedbackNoticeVersion] = web
    ? await Promise.all(['terms', 'privacy', 'feedback-privacy'].map(version)) : ['', '', ''];

  const favicons = await Promise.all(faviconFiles.map(async icon => {
    if (!web || command !== 'build') return { ...icon, href: `/${icon.file}` };
    const source = await readFile(new URL(`./public/${icon.file}`, import.meta.url));
    const { name, ext } = parse(icon.file);
    const hash = createHash('sha256').update(source).digest('hex').slice(0, 16);
    return { ...icon, href: `/assets/${name}.${hash}${ext}`, source };
  }));
  const faviconLinks = favicons.map(({ rel, type, sizes, href }) =>
    `<link rel="${rel}" type="${type}" sizes="${sizes}" href="${href}" />`,
  ).join('\n    ');

  return {
  // The hosted Pages artifact follows the candidate SHA without an Ops variable.
  define: {
    'import.meta.env.ARCANE_ANALYTICS': JSON.stringify(qa || stageAnalytics),
    ...(web && { 'import.meta.env.VITE_CHRONICLES_ONBOARDING': JSON.stringify(env.VITE_CHRONICLES_ONBOARDING ?? '1') }),
  },
  build: web ? {
    // The public CSP serves fonts only from this origin, including small font subsets.
    assetsInlineLimit: (file) => /\.woff2?$/i.test(file) ? false : undefined,
    rollupOptions: { input: ['index.html', 'about.html', 'feedback.html', 'feedback-privacy.html', 'terms.html', 'privacy.html', 'credits.html', 'licenses/index.html'] },
  } : qa ? {
    outDir: 'dist-qa',
    rollupOptions: { input: ['index.html', 'qa/index.html'] },
  } : undefined,
  plugins: [react(), {
    name: 'arcane-attribution',
    transformIndexHtml(html) {
      html = html.replace('<!-- ARCANE_FAVICON -->', faviconLinks);
      if (!web) return html;
      const metadata = [
        ['og:url', `${webOrigin}/`],
        ['og:image', `${webOrigin}/arcane-poker-share.png`],
        ['og:image:alt', 'Portal do Véu de Arcane Poker'],
      ].map(([key, value]) => `<meta property="${key}" content="${value}" />`).join('\n    ');
      return html.replace('<!-- ARCANE_WEB_META -->', metadata)
        .replace('__ARCANE_TERMS_VERSION__', termsVersion)
        .replace('__ARCANE_PRIVACY_VERSION__', privacyVersion)
        .replace('__ARCANE_FEEDBACK_NOTICE_VERSION__', feedbackNoticeVersion)
        .replaceAll('__ARCANE_INSTITUTIONAL_CONTACT__', INSTITUTIONAL_CONTACT);
    },
    async generateBundle() {
      const [rootLicense, approvedLicense] = await Promise.all([
        readFile(new URL('../LICENSE', import.meta.url)),
        readFile(new URL('../LICENSES/PolyForm-Noncommercial-1.0.0.txt', import.meta.url)),
      ]);
      if (!rootLicense.equals(approvedLicense)) throw new Error('Canonical LICENSE must match the approved PolyForm terms.');
      const notices = [
        ['PolyForm-Noncommercial-1.0.0.txt', '../LICENSE'],
        ['NOTICE.txt', '../NOTICE'],
        ['MIT.txt', '../LICENSES/Arcane-Poker-MIT-Historical.txt'],
        ['THIRD_PARTY_NOTICES.txt', '../THIRD_PARTY_NOTICES.txt'],
        ['third-party-audio.md', '../docs/THIRD_PARTY_AUDIO_LICENSES.md'],
        ['AUDIO_PROVENANCE_MANIFEST.json', '../docs/AUDIO_PROVENANCE_MANIFEST.json'],
        ['intl-messageformat-BSD-3-Clause.txt', './node_modules/intl-messageformat/LICENSE.md'],
        ['formatjs-icu-messageformat-parser-MIT.txt', './node_modules/@formatjs/icu-messageformat-parser/LICENSE.md'],
        ['formatjs-icu-skeleton-parser-MIT.txt', './node_modules/@formatjs/icu-skeleton-parser/LICENSE.md'],
        ['formatjs-fast-memoize-MIT.txt', './node_modules/@formatjs/fast-memoize/LICENSE.md'],
        ...fontPackages.map(font => [font + '-OFL.txt', './node_modules/@fontsource/' + font + '/LICENSE']),
      ];
      await Promise.all(notices.map(async ([name, path]) => {
        const source = await readFile(new URL(path, import.meta.url), 'utf8');
        this.emitFile({ type: 'asset', fileName: 'licenses/' + name, source });
      }));
      if (web) {
        for (const { href, source } of favicons) {
          if (source) this.emitFile({ type: 'asset', fileName: href.slice(1), source });
        }
        const share = await readFile(new URL('./web-assets/arcane-poker-share.png', import.meta.url));
        this.emitFile({ type: 'asset', fileName: 'arcane-poker-share.png', source: share });
        const csp = [
          "default-src 'self'", `script-src 'self'${turnstileOrigin}`, "style-src 'self' 'unsafe-inline'",
          `connect-src 'self' ${authOrigin}`, `frame-src ${turnstileOrigin.trim() || "'none'"}`,
          "img-src 'self' data:", "font-src 'self'", "media-src 'self'", "object-src 'none'",
          "frame-ancestors 'none'", "base-uri 'none'", "form-action 'self'", 'upgrade-insecure-requests',
        ].join('; ');
        this.emitFile({ type: 'asset', fileName: '_headers', source: `/*
  Content-Security-Policy: ${csp}
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Strict-Transport-Security: max-age=31536000
/
  Cache-Control: no-cache
/release.json
  Cache-Control: no-store
/assets/*
  Cache-Control: public, max-age=31536000, immutable
${faviconFiles.map(({ file }) => `/${file}\n  Cache-Control: no-cache`).join('\n')}
` });
      }
    },
  }],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${apiPort}`,
        changeOrigin: true,
      },
      '/audio-review': {
        target: `http://127.0.0.1:${apiPort}`,
        changeOrigin: true,
      },
    },
  },
  };
});

