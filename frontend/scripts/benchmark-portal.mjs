import { chromium } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';

const [address, output, baselinePath] = process.argv.slice(2);
if (!address || !output) throw new Error('Usage: node scripts/benchmark-portal.mjs <loopback-url> <output.json> [baseline.json]');
const url = new URL(address);
if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) throw new Error('Use a loopback URL.');

const browser = await chromium.launch({ headless: true });
const styles = ['no-preference', 'reduce'];
const samples = [];
const assetKinds = ['script', 'stylesheet', 'font', 'image', 'media'];
const assetFailure = (request) => request.url().startsWith(url.origin + '/')
  && (assetKinds.includes(request.resourceType()) || /\.(png|webp|woff2?|ogg)(?:$|\?)/.test(request.url()));
try {
  for (const reducedMotion of styles) {
    for (let repeat = 0; repeat < 3; repeat++) {
      const context = await browser.newContext({ viewport: { width: 1366, height: 820 }, reducedMotion });
      try {
        const page = await context.newPage();
        const assetErrors = [];
        page.on('requestfailed', request => {
          if (assetFailure(request)) assetErrors.push(new URL(request.url()).pathname);
        });
        page.on('response', response => {
          if (!assetFailure(response.request())) return;
          const name = new URL(response.url()).pathname;
          const contentType = response.headers()['content-type'] ?? '';
          if (response.status() >= 400 || contentType.includes('text/html')) assetErrors.push(name);
        });
        const devtools = await context.newCDPSession(page);
        await devtools.send('Performance.enable');
        await page.goto(url.href, { waitUntil: 'load' });
        await page.getByTestId('btn-play-expedition').waitFor();
        const before = await devtools.send('Performance.getMetrics');
        await page.waitForTimeout(1000); // Fixed observation window for idle CPU and animations.
        const after = await devtools.send('Performance.getMetrics');
        const metrics = await page.evaluate(() => {
          const resources = performance.getEntriesByType('resource');
          const bytes = (name) => resources.filter((resource) => new URL(resource.name).pathname.match(name))
            .reduce((total, resource) => total + resource.encodedBodySize, 0);
          return {
            first_contentful_paint_ms: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
            js_bytes: bytes(/\.js$/), css_bytes: bytes(/\.css$/), font_bytes: bytes(/\.woff2?$/),
            image_bytes: bytes(/\.(png|svg|webp)$/), audio_bytes: bytes(/\.ogg$/),
            running_animations: document.getAnimations().filter((animation) => animation.playState === 'running').length,
          };
        });
        const taskTime = (snapshot) => snapshot.metrics.find((metric) => metric.name === 'TaskDuration').value;
        samples.push({
          reducedMotion, idle_main_thread_ms: (taskTime(after) - taskTime(before)) * 1000,
          asset_errors: [...new Set(assetErrors)].sort(), ...metrics,
        });
      } finally {
        await context.close();
      }
    }
  }
  const byteFields = ['js_bytes', 'css_bytes', 'font_bytes', 'image_bytes', 'audio_bytes'];
  const minimumAllowance = 8192;
  const reviewThreshold = 0.10;
  const medians = (values) => Object.fromEntries(styles.map((mode) => [mode, Object.fromEntries(
    byteFields.map((field) => {
      const sorted = values.filter((sample) => sample.reducedMotion === mode).map((sample) => sample[field])
        .sort((a, b) => a - b);
      if (sorted.length !== 3 || sorted.some((value) => !Number.isFinite(value))) {
        throw new Error('Expected three measurements per motion profile.');
      }
      return [field, sorted[1]];
    }),
  )]));
  const medianBytes = medians(samples);
  const review = [];
  if (baselinePath) {
    const baseline = JSON.parse(await readFile(baselinePath, 'utf8'));
    if (baseline.chromium !== browser.version()) throw new Error('Use the same Chromium build for both measurements.');
    const reference = medians(baseline.samples);
    for (const mode of styles) {
      for (const field of byteFields) {
        const before = reference[mode][field];
        const after = medianBytes[mode][field];
        const allowance = Math.max(minimumAllowance, before * reviewThreshold);
        if (after > before + allowance) review.push({ mode, field, before, after, allowance });
      }
    }
  }
  await writeFile(output, JSON.stringify({ chromium: browser.version(), samples, medianBytes, review }, null, 2) + '\n');
  if (samples.some(sample => sample.asset_errors.length || (
    sample.reducedMotion === 'reduce' && sample.running_animations !== 0
  ))) process.exitCode = 1;
  else if (review.length) process.exitCode = 2;
} finally {
  await browser.close();
}
