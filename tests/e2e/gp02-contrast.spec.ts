/**
 * GP-02 WCAG 2.1 AA contrast measurement.
 *
 * Measures the *rendered* colours of real text nodes and computes the WCAG contrast ratio
 * against the actual backdrop. Values come from getComputedStyle on the live page, not
 * from reading the token file.
 *
 * Gradient backdrops. Several backdrops here are gradients (`.dark-band`, `.btn-primary`),
 * which have no `backgroundColor` to read. Walking the ancestor chain for an opaque
 * `backgroundColor` skips past them and compares, say, white hero text against the page
 * canvas — a false failure. So when an ancestor carries a background-image, this spec
 * parses that gradient's colour stops and scores the text against the WORST stop, i.e.
 * the one giving the lowest contrast. That is a conservative bound: if the worst point of
 * the gradient passes AA, every point of it passes.
 *
 * No axe dependency is added; GP-02 is not authorised to add packages. Stated limitation:
 * this covers text contrast only, not a full axe ruleset, and it does not model the
 * blurred `.aurora` decorations that sit behind content inside the dark bands.
 *
 * AA thresholds: 4.5:1 normal text, 3:1 large text (>=24px, or >=18.66px bold).
 */
import { expect, test } from '@playwright/test';
import { measureContrast } from './helpers/contrast';

for (const lang of [
  { path: '/', code: 'bn' },
  { path: '/en', code: 'en' },
  // GP-02B: the business sections (products, projects, case studies, industries,
  // insights, why-us, final CTA) only have content in the development preview, so
  // measuring the homepage alone would never exercise them. Set GP02_CONTRAST_PREVIEW=1
  // against a dev server to include them.
  ...(process.env.GP02_CONTRAST_PREVIEW
    ? ([
        { path: '/dev/showcase?lang=bn&state=populated', code: 'bn-preview' },
        { path: '/dev/showcase?lang=en&state=populated', code: 'en-preview' },
      ] as const)
    : []),
]) {
  for (const theme of ['light', 'dark'] as const) {
    test(`contrast AA — ${lang.code} ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.addInitScript((mode) => {
        try {
          localStorage.setItem('rb-theme', mode as string);
        } catch {
          /* ignore */
        }
      }, theme);
      await page.goto(lang.path, { waitUntil: 'load' });
      await page.evaluate((mode) => {
        document.documentElement.classList.toggle('dark', mode === 'dark');
      }, theme);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(1200);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(500);

      const { measured, gradientResolved, excluded, failures } = await measureContrast(page);

      console.log(
        `\n[contrast] ${lang.code}/${theme}: ${measured} text nodes measured ` +
          `(${gradientResolved} vs worst gradient stop, ${excluded} fixed-overlay nodes in the header test), ${failures.length} below AA`,
      );
      for (const f of failures) {
        console.log(
          `  FAIL ${f.ratio}:1 (needs ${f.required}) ${f.selector} ${f.fontSize}px — ` +
            `"${f.text}" ${f.fg} on ${f.bg}${f.viaGradient ? ' [gradient]' : ''}`,
        );
      }

      expect(measured, 'measured a meaningful number of text nodes').toBeGreaterThan(20);
      expect(failures, `${failures.length} text nodes below WCAG AA`).toEqual([]);
    });
  }
}

/**
 * The site header is a fixed overlay with two real states, so it is measured directly
 * rather than through the ancestor walk above:
 *   state 1 — scrollY 0: transparent bar, white text, sitting over the dark hero band.
 *   state 2 — scrolled:  solid --rb-header bar, themed text.
 * Both are checked against the backdrop that actually paints behind them.
 */
for (const theme of ['light', 'dark'] as const) {
  test(`contrast AA — header both states (${theme})`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.addInitScript((mode) => {
      try {
        localStorage.setItem('rb-theme', mode as string);
      } catch {
        /* ignore */
      }
    }, theme);
    await page.goto('/en', { waitUntil: 'load' });
    await page.evaluate((mode) => {
      document.documentElement.classList.toggle('dark', mode === 'dark');
    }, theme);
    await page.waitForTimeout(500);

    const read = () =>
      page.evaluate(() => {
        const parse = (v: string) => {
          const m = v.match(/rgba?\(([^)]+)\)/);
          if (!m) return null;
          const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
          return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1] as number[];
        };
        const header = document.querySelector('header')!;
        const link = header.querySelector('nav a')!;
        const hero = document.querySelector('#top')!;
        return {
          linkColor: parse(getComputedStyle(link).color),
          headerBg: parse(getComputedStyle(header).backgroundColor),
          // Lightest stop of the hero band gradient = worst case for white text.
          heroStops: (getComputedStyle(hero).backgroundImage.match(/rgba?\([^)]+\)/g) || []).map(parse),
          pageBg: parse(getComputedStyle(document.body).backgroundColor),
        };
      });

    const ch = (c: number) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    const lum = (c: number[]) => 0.2126 * ch(c[0]) + 0.7152 * ch(c[1]) + 0.0722 * ch(c[2]);
    const ratio = (a: number[], b: number[]) =>
      (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    const over = (fg: number[], bg: number[]) =>
      [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3]));

    // --- state 1: top of page, transparent header over the hero band ---
    const top = await read();
    const worstHero = top.heroStops!.reduce(
      (worst, stop) => (ratio(top.linkColor!, stop!) < ratio(top.linkColor!, worst!) ? stop : worst),
      top.heroStops![0],
    )!;
    const topRatio = ratio(top.linkColor!, worstHero);
    console.log(`[header/${theme}] transparent over hero: ${topRatio.toFixed(2)}:1`);
    expect(topRatio, 'header nav link over the hero band').toBeGreaterThanOrEqual(4.5);

    // --- state 2: scrolled, solid header bar ---
    // `html { scroll-behavior: smooth }` animates the jump, so wait for the header to
    // actually reach its solid state instead of assuming a fixed delay. Without this the
    // measurement silently reads state 1 again, which passes in dark mode by coincidence.
    await page.evaluate(() => window.scrollTo({ top: 900, behavior: 'instant' as ScrollBehavior }));
    await page.waitForFunction(
      () => {
        const header = document.querySelector('header');
        if (!header) return false;
        const bg = getComputedStyle(header).backgroundColor.match(/rgba?\(([^)]+)\)/);
        if (!bg) return false;
        const parts = bg[1].split(/[\s,/]+/).filter(Boolean).map(Number);
        const alpha = parts.length > 3 ? parts[3] : 1;
        return alpha > 0.1;
      },
      undefined,
      { timeout: 5000 },
    );
    await page.waitForTimeout(400);
    const scrolled = await read();
    const bar = over(scrolled.headerBg!, scrolled.pageBg!);
    const scrolledRatio = ratio(scrolled.linkColor!, bar);
    console.log(`[header/${theme}] solid bar when scrolled: ${scrolledRatio.toFixed(2)}:1`);
    expect(scrolledRatio, 'header nav link on the solid bar').toBeGreaterThanOrEqual(4.5);
  });
}
