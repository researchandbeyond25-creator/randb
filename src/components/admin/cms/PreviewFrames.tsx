'use client';

import { useMemo, useState } from 'react';

/**
 * GP-04 — language, theme and width, in one frame.
 *
 * The frame is sized rather than scaled: a scaled screenshot hides a real wrapping
 * problem, and the point of the preview is to catch exactly those. At widths wider than
 * the panel the frame scrolls horizontally instead.
 *
 * The theme is passed to the preview route as a query parameter, which the pre-paint
 * boot script reads, so the frame paints in the chosen theme rather than flashing the
 * other one first.
 */

const WIDTHS = [
  { value: 360, label: 'Phone · 360' },
  { value: 768, label: 'Tablet · 768' },
  { value: 1280, label: 'Computer · 1280' },
] as const;

export default function PreviewFrames() {
  const [lang, setLang] = useState<'bn' | 'en'>('bn');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [width, setWidth] = useState<number>(1280);

  const src = useMemo(() => `/preview/${lang}?theme=${theme}`, [lang, theme]);

  return (
    <div className="p-4">
      <div className="mb-4 flex flex-wrap items-end gap-4">
        <label className="block">
          <span className="ad-label">Language</span>
          <select className="ad-input" value={lang} onChange={(e) => setLang(e.target.value as 'bn' | 'en')}>
            <option value="bn">বাংলা (Bangla)</option>
            <option value="en">English</option>
          </select>
        </label>
        <label className="block">
          <span className="ad-label">Theme</span>
          <select className="ad-input" value={theme} onChange={(e) => setTheme(e.target.value as 'light' | 'dark')}>
            <option value="light">Day</option>
            <option value="dark">Night</option>
          </select>
        </label>
        <label className="block">
          <span className="ad-label">Width</span>
          <select className="ad-input" value={width} onChange={(e) => setWidth(Number(e.target.value))}>
            {WIDTHS.map((w) => (
              <option key={w.value} value={w.value}>
                {w.label}
              </option>
            ))}
          </select>
        </label>
        <a href={src} target="_blank" rel="noreferrer" className="ad-btn ad-btn-ghost">
          Open in a new tab
        </a>
      </div>

      <div className="overflow-x-auto">
        <iframe
          // The key forces a fresh document when the language or theme changes, so the
          // pre-paint theme script runs again instead of the frame keeping the old one.
          key={src}
          src={src}
          title={`Homepage draft, ${lang === 'bn' ? 'Bangla' : 'English'}, ${theme === 'dark' ? 'Night' : 'Day'} theme, ${width} pixels wide`}
          style={{ width, height: 720, border: '1px solid var(--rb-ad-line)', borderRadius: '0.5rem', background: '#fff' }}
          sandbox="allow-same-origin allow-scripts allow-forms"
        />
      </div>
    </div>
  );
}
