import { useEffect, useMemo, useState } from 'react';

export interface NavigateOptions {
  replace?: boolean;
}

export function normalizePath(path: string): string {
  const url = new URL(path, window.location.origin);
  url.pathname = url.pathname.replace(/\/+$/, '') || '/';
  return url.pathname + url.search + url.hash;
}

export function navigate(path: string, options: NavigateOptions = {}): void {
  const target = normalizePath(path);
  const current = window.location.pathname + window.location.search + window.location.hash;
  if (current === target) return;
  window.history[options.replace ? 'replaceState' : 'pushState'](null, '', target);
  window.dispatchEvent(new Event('app:navigate'));
  window.scrollTo(0, 0);
}

export function usePath(): string {
  const [path, setPath] = useState(() => normalizePath(window.location.pathname + window.location.search + window.location.hash));
  useEffect(() => {
    const update = () => setPath(normalizePath(window.location.pathname + window.location.search + window.location.hash));
    window.addEventListener('popstate', update);
    window.addEventListener('app:navigate', update);
    window.addEventListener('hashchange', update);
    return () => {
      window.removeEventListener('popstate', update);
      window.removeEventListener('app:navigate', update);
      window.removeEventListener('hashchange', update);
    };
  }, []);
  return path;
}

export function useRouteParams(pattern: RegExp, path: string): Record<string, string> | null {
  return useMemo(() => {
    const match = pattern.exec(path.split('?')[0]);
    if (!match?.groups) return null;
    return match.groups;
  }, [path, pattern]);
}
