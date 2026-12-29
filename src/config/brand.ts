export const APP_NAME = 'Morsiv';
export const APP_TAGLINE = 'Connect, co-scroll & curate together.';
export const APP_DOMAIN = 'morsiv.app';
export const APP_SCHEME = 'https://';

export const BRAND_COLORS = {
  canvas: '#FFFFFF',
  surface: '#F4F5F7',
  ink: '#1F2937',
  primary: '#0EA5A4',
  sage: '#7A9A7E',
  gold: '#EAB308',
  coral: '#E07A5F',
  oak: '#D6B38C',
  creamWall: '#FBF8F3',
} as const;

export function buildShareLink(path: string): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${APP_SCHEME}${APP_DOMAIN}${clean}`;
}
