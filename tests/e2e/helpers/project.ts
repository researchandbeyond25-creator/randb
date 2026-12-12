import { test } from '@playwright/test';

/**
 * Screenshot-capture specs set their own viewport sizes, so running them a second time
 * under the mobile project re-shoots identical layouts at a 3× device scale factor:
 * no extra coverage, two workers racing on one output directory, and full-page shots
 * at 1280 and 1920 that run past the test timeout.
 *
 * Call this at the module scope of a spec, or inside the `describe` that holds the
 * captures. It has to be a scope modifier rather than a `test.skip()` inside the test
 * body: a body-level skip only runs once Playwright has already built the `page`
 * fixture, and it was that fixture setup which was timing out.
 */
export const CAPTURE_PROJECT = 'chromium-desktop';

export function captureProjectOnly() {
  test.skip(() => test.info().project.name !== CAPTURE_PROJECT, 'capture project only');
}

/** For a `beforeAll` hook, which a scope modifier does not stop from running. */
export function isCaptureProject(projectName: string) {
  return projectName === CAPTURE_PROJECT;
}

/**
 * The GP-02B showcase preview is development-only: it 404s in a production build, by
 * design, because a page of synthetic content must never be reachable on the real site.
 *
 * Specs that drive it therefore cannot pass against a production server. Rather than
 * fail there and bury the real failures among them, those specs declare the dependency
 * and skip when a run says the showcase is absent — `GP02_SHOWCASE=0`. The default is
 * to expect it, so a genuinely broken showcase on a dev server is still a failure and
 * never a silent skip.
 */
export function showcaseRequired() {
  test.skip(process.env.GP02_SHOWCASE === '0', 'dev-only showcase is absent (GP02_SHOWCASE=0)');
}
