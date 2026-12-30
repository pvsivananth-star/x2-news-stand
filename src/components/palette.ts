export interface Palette {
  background: string;
  surface: string;
  soft: string;
  title: string;
  body: string;
  muted: string;
  accent: string;
  onAccent: string;
  link: string;
  border: string;
}

const DARK: Palette = {
  background: '#020817',
  surface: '#0f172a',
  soft: '#1e293b',
  title: '#f8fafc',
  body: '#cbd5e1',
  muted: '#94a3b8',
  accent: '#f59e0b',
  onAccent: '#111827',
  link: '#7dd3fc',
  border: '#1f2937',
};

const LIGHT: Palette = {
  background: '#f1f5f9',
  surface: '#ffffff',
  soft: '#e2e8f0',
  title: '#0f172a',
  body: '#334155',
  muted: '#526075',
  accent: '#f59e0b',
  onAccent: '#111827',
  link: '#0369a1',
  border: '#dfe7f5',
};

/** Returns a shared constant, so it is safe to pass to memoised components. */
export const getPalette = (themeMode: 'light' | 'dark'): Palette => (themeMode === 'dark' ? DARK : LIGHT);
