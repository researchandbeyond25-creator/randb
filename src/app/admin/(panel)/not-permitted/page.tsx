import { LinkButton, PageHeader, Panel } from '@/components/admin/kit/surfaces';
import { requireIdentity } from '@/lib/access/guard';
import { permissionDefinition } from '@/lib/access/permissions';

export const dynamic = 'force-dynamic';

/**
 * GP-07.4 — what an administrator sees when they reach something their role does not
 * cover.
 *
 * It names the missing authority on purpose. The alternative — a blank 404 — leaves the
 * person unable to tell a mistake from a missing permission, and leaves the owner unable
 * to grant the right thing. Naming a permission to somebody who already holds a valid
 * session discloses nothing: the registry is visible on the roles screen anyway.
 */
export default async function NotPermittedPage({
  searchParams,
}: {
  searchParams: Promise<{ need?: string }>;
}) {
  const identity = await requireIdentity();
  const { need } = await searchParams;
  const definition = need ? permissionDefinition(need) : null;

  return (
    <>
      <PageHeader
        title="Not permitted"
        description="Your role does not include this part of the admin panel."
      />
      <Panel padded>
        <div className="max-w-xl">
          <p className="text-[0.95rem]">
            You are signed in as <strong>{identity.email}</strong>
            {identity.roleName ? (
              <>
                {' '}
                with the <strong>{identity.roleName}</strong> role.
              </>
            ) : (
              <> with no role assigned, which permits nothing.</>
            )}
          </p>

          {definition ? (
            <div className="ad-card mt-4 p-4">
              <p className="text-muted text-[0.8rem] font-semibold tracking-wide uppercase">Missing permission</p>
              <p className="mt-1.5 font-semibold">{definition.label}</p>
              <p className="text-muted mt-1 text-[0.9rem]">{definition.description}</p>
              <p className="text-subtle mt-2 font-mono text-[0.8rem]">{definition.key}</p>
            </div>
          ) : null}

          <p className="text-muted mt-4 text-[0.9rem]">
            The owner can grant this on the roles screen. Nothing you did was recorded as an error — the attempt
            is in the audit trail as a denial, which is normal and expected.
          </p>

          <div className="mt-5 flex flex-wrap gap-2">
            <LinkButton href="/admin" variant="primary">
              Back to the overview
            </LinkButton>
          </div>
        </div>
      </Panel>
    </>
  );
}
