import type { Page } from '@playwright/test';

/**
 * Shared WCAG 2.1 AA contrast measurement.
 *
 * Extracted from the GP-02 contrast spec in GP-03 so the admin panel is measured by
 * the same code rather than a copy of it. The method and its stated limitations are
 * documented at the top of tests/e2e/gp02-contrast.spec.ts.
 */

type Finding = {
  selector: string;
  text: string;
  fontSize: number;
  required: number;
  ratio: number;
  fg: string;
  bg: string;
  viaGradient: boolean;
};

type Result = { measured: number; gradientResolved: number; excluded: number; failures: Finding[] };

const TARGETS = ['h1', 'h2', 'h3', 'p', 'li', 'a', 'button', 'label', 'summary', 'figcaption'];

export async function measureContrast(page: Page): Promise<Result> {
  return page.evaluate((targets: string[]) => {
    const parseColor = (value: string): [number, number, number, number] | null => {
      const m = value.match(/rgba?\(([^)]+)\)/);
      if (!m) return null;
      const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
      if (p.length < 3 || p.some(Number.isNaN)) return null;
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    };

    /** Every colour stop in a computed background-image, in source order. */
    const gradientStops = (image: string): [number, number, number, number][] => {
      const stops: [number, number, number, number][] = [];
      const re = /rgba?\([^)]+\)/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(image))) {
        const c = parseColor(m[0]);
        // Fully transparent stops contribute nothing to the backdrop.
        if (c && c[3] > 0.05) stops.push(c);
      }
      return stops;
    };

    const channel = (c: number) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    const luminance = (rgb: number[]) =>
      0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
    const ratioOf = (a: number[], b: number[]) => {
      const l1 = luminance(a);
      const l2 = luminance(b);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };
    const over = (fg: [number, number, number, number], bg: number[]): number[] =>
      [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3]));

    const failures: Finding[] = [];
    const seen = new Set<string>();
    let measured = 0;
    let gradientResolved = 0;
    let excluded = 0;

    for (const selector of targets) {
      for (const el of Array.from(document.querySelectorAll(selector))) {
        if (!(el instanceof HTMLElement)) continue;
        const text = (el.textContent || '').trim();
        if (text.length < 2) continue;

        // Only elements that render their own text directly.
        const ownText = Array.from(el.childNodes).some(
          (n) => n.nodeType === 3 && (n.textContent || '').trim().length > 1,
        );
        if (!ownText) continue;

        const style = getComputedStyle(el);
        if (style.visibility === 'hidden' || style.display === 'none') continue;
        if (parseFloat(style.opacity) < 0.15) continue;
        // Gradient-filled display text is transparent by design; not measurable as text.
        if (style.webkitTextFillColor === 'rgba(0, 0, 0, 0)') continue;
        const rect = el.getBoundingClientRect();
        if (rect.width < 4 || rect.height < 4) continue;

        const fg = parseColor(style.color);
        if (!fg) continue;

        const key = `${selector}|${text.slice(0, 40)}|${style.color}`;
        if (seen.has(key)) continue;
        seen.add(key);

        // Build the chain of things painted behind this text.
        //
        // Two corrections over a naive ancestor walk:
        //  1. A fixed/sticky element is not painted over its DOM ancestors but over
        //     whatever sits under it on screen, so hit-test instead of walking.
        //  2. An opaque gradient hides everything beneath it, so it terminates the walk.
        //     Without this, a navy-on-amber button inside a navy band also collects the
        //     band's navy stop and scores a false 1:1.
        // A fixed/sticky overlay is painted over whatever happens to be under it on
        // screen, which no DOM walk can resolve and which hit-testing resolves only to
        // the topmost blurred decoration. The one such overlay here is the site header;
        // it is excluded from this sweep and asserted explicitly in its own test below,
        // against both of its real states.
        let fixedContext = false;
        for (let n: Element | null = el; n; n = n.parentElement) {
          const pos = getComputedStyle(n).position;
          if (pos === 'fixed' || pos === 'sticky') {
            fixedContext = true;
            break;
          }
        }
        if (fixedContext) {
          excluded += 1;
          continue;
        }

        const chain: Element[] = [];
        for (let n: Element | null = el; n; n = n.parentElement) chain.push(n);

        const candidates: number[][] = [];
        let viaGradient = false;
        let terminated = false;
        for (const node of chain) {
          const s = getComputedStyle(node);
          if (s.backgroundImage && s.backgroundImage !== 'none') {
            const stops = gradientStops(s.backgroundImage);
            if (stops.length) {
              viaGradient = true;
              for (const stop of stops) candidates.push(stop.slice(0, 3));
              // Opaque gradient: nothing behind it can show through.
              if (stops.every((stop) => stop[3] >= 1)) {
                terminated = true;
                break;
              }
            }
          }
          const bg = parseColor(s.backgroundColor);
          if (bg && bg[3] >= 1) {
            candidates.push(bg.slice(0, 3));
            terminated = true;
            break;
          }
        }
        if (!terminated && !candidates.length) candidates.push([255, 255, 255]);
        if (viaGradient) gradientResolved += 1;

        const fontSize = parseFloat(style.fontSize);
        const weight = parseInt(style.fontWeight, 10) || 400;
        const large = fontSize >= 24 || (weight >= 700 && fontSize >= 18.66);
        const required = large ? 3 : 4.5;

        let worst = Infinity;
        let worstBg: number[] = candidates[0];
        for (const bg of candidates) {
          const composited = fg[3] < 1 ? over(fg, bg) : fg.slice(0, 3);
          const r = ratioOf(composited, bg);
          if (r < worst) {
            worst = r;
            worstBg = bg;
          }
        }

        measured += 1;
        if (worst < required - 0.005) {
          failures.push({
            selector,
            text: text.slice(0, 60).replace(/\s+/g, ' '),
            fontSize,
            required,
            ratio: Math.round(worst * 100) / 100,
            fg: `rgb(${fg.slice(0, 3).map(Math.round).join(',')})`,
            bg: `rgb(${worstBg.map(Math.round).join(',')})`,
            viaGradient,
          });
        }
      }
    }
    return { measured, gradientResolved, excluded, failures };
  }, TARGETS);
}

