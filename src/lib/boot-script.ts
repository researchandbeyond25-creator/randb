/**
 * Runs in the browser before the page is drawn (see src/components/RootLayout.tsx), so there is no flash of the wrong theme:
 *  - theme: the visitor's saved choice; otherwise THEME_DEFAULT
 *
 * THEME_DEFAULT: 'system' follows the visitor's device setting. Use 'light' or 'dark' to always start with one of them.
 *
 * GP-04 adds one exception, scoped to the admin-only draft preview: on a path under
 * /preview/ a `?theme=light|dark` parameter wins. That is how the Page Builder's
 * preview frame can show both themes side by side without writing to the admin's own
 * saved choice. The check is on the path, so a public URL cannot force a theme and the
 * visitor's saved preference remains the only thing that decides it on the website.
 */
export const THEME_DEFAULT: 'system' | 'light' | 'dark' = 'system';

export const bootScript = `(function(){var e=document.documentElement;try{var dark=null;if(location.pathname.indexOf('/preview/')===0){var m=location.search.match(/[?&]theme=(light|dark)/);if(m)dark=m[1]==='dark';}if(dark===null){var s=localStorage.getItem('rb-theme');var d='${THEME_DEFAULT}';dark=s?s==='dark':d==='dark'||(d==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);}if(dark)e.classList.add('dark');}catch(_){}})();`;
