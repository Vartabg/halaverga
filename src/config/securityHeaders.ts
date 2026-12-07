// Response headers applied by next.config.ts. Plain module with no path aliases so Next config loads it directly.
// There is deliberately no script CSP on the game page.
export interface HeaderRule { source: string; headers: { key: string; value: string }[] }

const h = (key: string, value: string) => ({ key, value });

export const COMMON_CSP = "frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'";
export const PERMISSIONS = 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), hid=(), browsing-topics=()';

export const securityHeaders: HeaderRule[] = [
  { source: '/(.*)', headers: [
    h('X-Frame-Options', 'DENY'),
    h('X-Content-Type-Options', 'nosniff'),
    h('Referrer-Policy', 'strict-origin-when-cross-origin'),
    h('Cross-Origin-Opener-Policy', 'same-origin'),
    h('Permissions-Policy', PERMISSIONS),
    h('Content-Security-Policy', COMMON_CSP),
  ] },
];
