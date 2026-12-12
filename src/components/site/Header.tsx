'use client';

import { useEffect, useRef, useState } from 'react';
import { IconArrowRight, IconClose, IconMenu } from '@/components/icons';
import { getDict, type Lang } from '@/lib/i18n';
import LangSwitch from './LangSwitch';
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';

const SECTIONS = ['services', 'process', 'about', 'faq'] as const;

/** One header link, as the Navigation Manager publishes it. */
export type HeaderLink = { label: string; href: string };

/**
 * GP-04 — the header's menu becomes data when the owner publishes one.
 *
 * `links` replaces the built-in four. The reading-progress bar, the active-section
 * highlight and the mobile index all keep working, because the highlight is keyed on
 * the id in a `#anchor` href rather than on a hard-coded list. A published link to
 * another page simply never becomes the active one, which is correct — it is not a
 * section of this page.
 *
 * With no published navigation the built-in menu stands, so the site is never left
 * without a way to move around it.
 */
export default function Header({
  lang,
  campaign,
  links,
}: {
  lang: Lang;
  campaign: string;
  links?: HeaderLink[];
}) {
  const t = getDict(lang);
  const menu: HeaderLink[] =
    links && links.length ? links : SECTIONS.map((id) => ({ label: t.nav[id], href: `#${id}` }));
  // The ids the observer watches, as one string so the effect below has a dependency
  // that can be compared by value: `menu` is rebuilt on every render, and an array
  // dependency would restart the observer each time.
  const observedIds = ['top', ...SECTIONS, 'reviews', 'inquiry']
    .concat(
      menu
        .map((link) => (link.href.startsWith('#') ? link.href.slice(1) : null))
        .filter((id): id is string => Boolean(id)),
    )
    .join(',');
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState<string>('');
  const progress = useRef<HTMLSpanElement>(null);

  // solid bar after the first few pixels + reading-progress line
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      setScrolled(window.scrollY > 12);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (progress.current) progress.current.style.transform = `scaleX(${max > 0 ? Math.min(1, window.scrollY / max) : 0})`;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  // highlight the menu item of the section being read
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setActive(entry.target.id);
      },
      { rootMargin: '-45% 0px -50% 0px' },
    );
    for (const id of new Set(observedIds.split(','))) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [observedIds]);

  // the open mobile menu covers the page, so stop the page behind it from scrolling
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  const solid = scrolled || open;

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 border-b transition-[background-color,border-color,color,box-shadow] duration-300 ${
        open
          ? // no blur while the menu is open: a blurred bar would trap the full-screen menu inside itself
            'border-line bg-bg text-heading'
          : scrolled
            ? 'border-line bg-[var(--rb-header)] text-heading shadow-[0_8px_30px_-22px_rgb(0_0_0/0.6)] backdrop-blur-md'
            : // Over the hero band, which is light in Day Mode and navy in Night Mode:
              // follow the band's own text colour instead of assuming white.
              'border-transparent bg-transparent band-text'
      }`}
    >
      <div className="mx-auto flex h-[4.25rem] max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <a href="#top" aria-label={t.nav.home} className="shrink-0">
          <Logo onBand={!solid} stacked />
        </a>

        {/* GP-02A: the links sit in their own contained group, so the bar reads as
            brand | navigation | actions instead of one undifferentiated row. */}
        <nav
          aria-label={t.nav.main}
          className={`hidden items-center gap-1 rounded-full border px-2 py-1 transition-colors duration-300 lg:flex ${
            solid ? 'border-line bg-surface-2/70' : 'band-line band-chip backdrop-blur'
          }`}
        >
          {menu.map((link) => {
            const on = link.href === `#${active}`;
            return (
              <a
                key={link.href + link.label}
                href={link.href}
                aria-current={on ? 'true' : undefined}
                className={`relative rounded-full px-3.5 py-2 text-step-sm transition-[background-color,opacity] duration-200 ${
                  on
                    ? solid
                      ? 'bg-surface text-signal font-semibold opacity-100 shadow-[var(--rb-shadow-xs)]'
                      : 'bg-surface/60 font-semibold opacity-100'
                    : 'opacity-75 hover:opacity-100'
                }`}
              >
                {link.label}
              </a>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <LangSwitch lang={lang} campaign={campaign} label={t.switches.language} />
          <ThemeToggle label={t.switches.theme} />
          {/* GP-02: was md: (768px), so every phone lost the header CTA entirely.
              From sm: up it is a real button; below that the full-width CTA inside the
              mobile menu carries the action, rather than crowding a 360px bar. */}
          <a href="#inquiry" className="btn-primary ml-1 hidden !px-5 !py-2.5 sm:inline-flex">
            {t.nav.ctaShort}
          </a>
          <button
            type="button"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-current/25 lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? t.nav.close : t.nav.open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <IconClose size={21} /> : <IconMenu size={21} />}
          </button>
        </div>
      </div>

      {/* reading progress */}
      <span
        ref={progress}
        aria-hidden
        className="absolute inset-x-0 bottom-[-1px] block h-0.5 origin-left scale-x-0 bg-gradient-to-r from-brand-cyan via-brand-blue to-brand-orange"
      />

      {open && (
        <nav
          id="mobile-menu"
          aria-label={t.nav.mobile}
          className="fixed inset-x-0 bottom-0 top-[4.25rem] overflow-y-auto border-t border-line bg-bg px-4 pb-8 pt-2 text-heading lg:hidden"
        >
          {/* GP-02A: numbered rows with a chevron and an active marker, so the menu
              reads as a navigable index rather than a stack of plain links. */}
          <ul className="pt-2">
            {menu.map((link, i) => {
              const on = link.href === `#${active}`;
              return (
                <li key={link.href + link.label}>
                  <a
                    href={link.href}
                    aria-current={on ? 'true' : undefined}
                    className="hero-rise border-line flex min-h-16 items-center gap-4 border-b"
                    style={{ '--d': `${i * 50}ms` } as React.CSSProperties}
                    onClick={() => setOpen(false)}
                  >
                    <span
                      aria-hidden
                      className={`font-display text-step-xs font-bold tabular-nums ${
                        on ? 'text-signal' : 'text-subtle'
                      }`}
                    >
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span className={`flex-1 text-step-md ${on ? 'text-signal font-semibold' : 'font-medium'}`}>
                      {link.label}
                    </span>
                    <IconArrowRight size={18} className="text-subtle shrink-0" />
                  </a>
                </li>
              );
            })}
          </ul>

          <a
            href="#inquiry"
            className="btn-primary hero-rise mt-7 w-full"
            style={{ '--d': '240ms' } as React.CSSProperties}
            onClick={() => setOpen(false)}
          >
            {t.nav.cta}
          </a>
        </nav>
      )}
    </header>
  );
}
