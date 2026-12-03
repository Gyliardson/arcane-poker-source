import { chromium } from '@playwright/test';
import { writeFile } from 'node:fs/promises';

const [address, output] = process.argv.slice(2);
if (!address || !output) throw new Error('Usage: node scripts/benchmark-portal.mjs <loopback-url> <output.json>');
const url = new URL(address);
if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) throw new Error('Use a loopback URL.');

const browser = await chromium.launch({ headless: true });
const styles = ['no-preference', 'reduce'];
const samples = [];
try {
  for (const reducedMotion of styles) {
    for (let repeat = 0; repeat < 3; repeat++) {
      const context = await browser.newContext({ viewport: { width: 1366, height: 820 }, reducedMotion });
      try {
        const page = await context.newPage();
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
        samples.push({ reducedMotion, idle_main_thread_ms: (taskTime(after) - taskTime(before)) * 1000, ...metrics });
      } finally {
        await context.close();
      }
    }
  }
  await writeFile(output, JSON.stringify({ chromium: browser.version(), samples }, null, 2) + '\n');
} finally {
  await browser.close();
}
