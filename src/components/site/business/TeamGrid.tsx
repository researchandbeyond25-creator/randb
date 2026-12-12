import { getDict, type Lang } from '@/lib/i18n';
import type { TeamMember } from '@/lib/content/types';
import { MediaFrame } from './primitives';

/**
 * GP-02B — verified team profiles.
 *
 * Rendered inside the About section rather than as its own band. Qualifications are
 * listed only where the owner supplied them; nothing is inferred and no placeholder
 * credential is ever shown.
 */
export default function TeamGrid({ lang, team }: { lang: Lang; team: TeamMember[] }) {
  const t = getDict(lang).business.team;
  if (team.length === 0) return null;

  return (
    <div className="mt-14">
      <h3 className="text-muted text-[0.78rem] font-semibold uppercase tracking-[0.18em]">{t.kicker}</h3>
      <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {team.map((member, i) => (
          <li key={member.id} data-reveal style={{ '--d': `${i * 90}ms` } as React.CSSProperties}>
            <article className="card lift flex h-full flex-col p-6">
              {member.photo ? (
                <MediaFrame media={member.photo} ratio="1 / 1" className="w-20 !rounded-full" sizes="80px" />
              ) : null}
              <h4 className="text-heading mt-4 font-display text-step-lg font-semibold">{member.name}</h4>
              <p className="text-signal mt-0.5 text-step-sm font-medium">{member.role}</p>
              {member.bio ? <p className="text-muted mt-3 text-step-sm leading-relaxed">{member.bio}</p> : null}

              {member.qualifications.length > 0 ? (
                <>
                  <h5 className="text-muted mt-5 text-[0.75rem] font-semibold uppercase tracking-wide">
                    {t.qualifications}
                  </h5>
                  <ul className="text-muted mt-1.5 space-y-1 text-[0.85rem]">
                    {member.qualifications.map((q) => (
                      <li key={q}>{q}</li>
                    ))}
                  </ul>
                </>
              ) : null}

              {member.links.length > 0 ? (
                <ul className="mt-auto flex flex-wrap gap-3 pt-5">
                  {member.links.map((link) => (
                    <li key={link.href}>
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-signal hover:text-signal-600 text-step-sm font-semibold"
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : null}
            </article>
          </li>
        ))}
      </ul>
    </div>
  );
}
