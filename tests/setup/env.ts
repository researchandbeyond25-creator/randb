/**
 * Per-file environment variables for tests.
 *
 * `vi.stubEnv` with `vi.unstubAllEnvs` looks file-local but is not: the vmThreads pool
 * runs several test files against one shared `process.env`, so one file's
 * `unstubAllEnvs` restores another file's stubs while that file is still running. The
 * symptom was a TLS test that passed alone and failed about one run in four alongside
 * the rest of the suite.
 *
 * These two functions touch only the keys the calling file set. Each test file gets its
 * own module instance, so each gets its own record of what to put back.
 */

const saved = new Map<string, string | undefined>();

/** Sets one variable, remembering whatever was there before. */
export function setEnv(key: string, value: string): void {
  if (!saved.has(key)) saved.set(key, process.env[key]);
  process.env[key] = value;
}

/** Puts back only the variables this file changed. */
export function restoreEnv(): void {
  for (const [key, value] of saved) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  saved.clear();
}

/** Removes one variable, remembering whatever was there before. */
export function clearEnv(key: string): void {
  if (!saved.has(key)) saved.set(key, process.env[key]);
  delete process.env[key];
}
