import { describe, expect, it } from 'vitest';
import nextConfig from '../next.config';
import { COMMON_CSP, PERMISSIONS } from '../src/config/securityHeaders';

describe('security headers & image configuration', () => {
  it('disables unauthenticated image resizing and X-Powered-By header', () => {
    expect(nextConfig.images?.unoptimized).toBe(true);
    expect(nextConfig.poweredByHeader).toBe(false);
  });

  it('serves baseline security headers on /(.*)', async () => {
    const rules = await nextConfig.headers!();
    const globalRule = rules.find(r => r.source === '/(.*)');
    expect(globalRule).toBeDefined();
    const map = Object.fromEntries(globalRule!.headers.map(h => [h.key, h.value]));
    expect(map['X-Frame-Options']).toBe('DENY');
    expect(map['X-Content-Type-Options']).toBe('nosniff');
    expect(map['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(map['Cross-Origin-Opener-Policy']).toBe('same-origin');
    expect(map['Permissions-Policy']).toBe(PERMISSIONS);
    expect(map['Content-Security-Policy']).toBe(COMMON_CSP);
  });
});
