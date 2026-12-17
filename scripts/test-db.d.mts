/**
 * Types for the disposable-namespace helper, so a TypeScript test can import it.
 *
 * The script itself stays plain JavaScript: it runs from `node --env-file=.env` with no
 * build step, which is the point of it. This declares only the two functions a test uses.
 */
export declare const SCHEMA_PREFIX: string;

export declare function createIsolatedSchema(options?: {
  runId?: string;
  seed?: boolean;
  admin?: boolean;
  quiet?: boolean;
}): Promise<{ runId: string; schema: string; url: string }>;

export declare function dropSchema(schema: string, options?: { quiet?: boolean }): Promise<void>;
