/**
 * GP-02 laboratory performance measurement.
 *
 * LABORATORY, NOT FIELD. These are lab numbers from one headless Chromium on the
 * developer machine against a local production build and a local database. They are not
 * real-user Core Web Vitals: no field RUM is collected by this project, so no claim is
 * made about what real visitors experience. Treat them as a regression guard and a
 * relative before/after signal only.
 *
 * Warm runs only: the page is loaded once to warm the server and the database pool, then
 * measured. Target per the GP-02 brief: warm LCP < 2.5 s under these conditions.
 */
import { expect, test } from '@playwright/test';

type Vitals = { lcp: number; fcp: number; ttfb: number; domContentLoaded: number; load: number };

const RUNS = 3;

/**
 * Measure alone. Run this spec in one project with `--workers=1` against a local
 * production build: sharing the machine with other Playwright workers, or pointing it
 * at `next dev`, measures the load on the box rather than the page — a mixed full-suite
 * run against the dev server reported ~3.0s LCP for a page that measures well under the
 * target when it has the machine to itself.
 */
test.describe.configure({ mode: 'serial' });
test.skip(() => test.info().project.name !== 'chromium-desktop', 'single-project measurement');

for (const path of ['/', '/en']) {
  test(`warm lab vitals — ${path}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 900 });

    // Warm the server, the route and the database pool before measuring.
    await page.goto(path, { waitUntil: 'load' });
    await page.waitForTimeout(500);

    const samples: Vitals[] = [];
    for (let i = 0; i < RUNS; i += 1) {
      await page.goto('about:blank');
      await page.goto(path, { waitUntil: 'load' });

      const vitals = await page.evaluate(
        () =>
          new Promise<Vitals>((resolve) => {
            let lcp = 0;
            try {
              new PerformanceObserver((list) => {
                for (const entry of list.getEntries()) {
                  lcp = Math.max(lcp, entry.startTime);
                }
              }).observe({ type: 'largest-contentful-paint', buffered: true });
            } catch {
              /* observer unsupported */
            }

            // Give LCP candidates time to settle, then read navigation + paint timings.
            setTimeout(() => {
              const nav = performance.getEntriesByType(
                'navigation',
              )[0] as PerformanceNavigationTiming | undefined;
              const fcpEntry = performance
                .getEntriesByType('paint')
                .find((e) => e.name === 'first-contentful-paint');
              resolve({
                lcp,
                fcp: fcpEntry ? fcpEntry.startTime : 0,
                ttfb: nav ? nav.responseStart - nav.requestStart : 0,
                domContentLoaded: nav ? nav.domContentLoadedEventEnd : 0,
                load: nav ? nav.loadEventEnd : 0,
              });
            }, 2500);
          }),
      );
      samples.push(vitals);
    }

    const median = (values: number[]) => {
      const s = [...values].sort((a, b) => a - b);
      return s[Math.floor(s.length / 2)];
    };
    const result = {
      lcp: median(samples.map((s) => s.lcp)),
      fcp: median(samples.map((s) => s.fcp)),
      ttfb: median(samples.map((s) => s.ttfb)),
      load: median(samples.map((s) => s.load)),
    };

    console.log(
      `\n[lab vitals] ${path} median of ${RUNS} warm runs — ` +
        `LCP ${result.lcp.toFixed(0)}ms, FCP ${result.fcp.toFixed(0)}ms, ` +
        `TTFB ${result.ttfb.toFixed(0)}ms, load ${result.load.toFixed(0)}ms`,
    );
    console.log(
      `[lab vitals] ${path} raw LCP: ${samples.map((s) => Math.round(s.lcp)).join(', ')} ms`,
    );

    expect(result.lcp, 'warm lab LCP under the 2.5s target').toBeLessThan(2500);
  });
}
