import { describe, it, expect } from 'vitest';
import { contentSecurityPolicy, mapTiles, publicRuntimeConfig } from '@/lib/runtime-config.server';

function directive(policy: string, name: string) {
  return policy.split('; ').find((part) => part.startsWith(`${name} `));
}

describe('contentSecurityPolicy', () => {
  it('names no third party when none is configured', () => {
    const policy = contentSecurityPolicy('abc', {});
    expect(directive(policy, 'script-src')).toBe("script-src 'self' 'nonce-abc'");
    expect(directive(policy, 'connect-src')).toBe("connect-src 'self' https://data.geopf.fr");
  });

  it('lets the browser reach an API on a host of its own', () => {
    const policy = contentSecurityPolicy('abc', { API_URL: 'https://api.example.test/v1' });
    expect(directive(policy, 'connect-src')).toBe(
      "connect-src 'self' https://data.geopf.fr https://api.example.test"
    );
  });

  it('lets any page frame a framable page only', () => {
    expect(directive(contentSecurityPolicy('abc', {}), 'frame-ancestors')).toBe(
      "frame-ancestors 'self'"
    );
    expect(contentSecurityPolicy('abc', {}, { framable: true })).not.toContain('frame-ancestors');
  });

  it('takes the Sentry host from the DSN, without its key', () => {
    const policy = contentSecurityPolicy('abc', {
      SENTRY_DSN: 'https://key@errors.example.test/1',
    });
    expect(directive(policy, 'connect-src')).toBe(
      "connect-src 'self' https://data.geopf.fr https://errors.example.test"
    );
    expect(policy).not.toContain('key@');
  });
});

describe('publicRuntimeConfig', () => {
  it('leaves the rest of the environment out', () => {
    const config = publicRuntimeConfig({
      API_URL: '/v1',
      API_INTERNAL_URL: 'http://backend:5000/v1',
    });
    expect(JSON.stringify(config)).not.toContain('backend');
  });

  it('links a document only from an https address', () => {
    const config = publicRuntimeConfig({
      TERMS_URL: 'javascript:alert(1)',
      DPA_URL: ' https://example.org/dpa.pdf ',
      LEGAL_NOTICE_URL: 'http://example.org/legal',
    });

    expect(config.TERMS_URL).toBe('');
    expect(config.DPA_URL).toBe('https://example.org/dpa.pdf');
    expect(config.LEGAL_NOTICE_URL).toBe('');
  });

  it('names the operator as set, without its surrounding spaces', () => {
    expect(publicRuntimeConfig({ OPERATOR_NAME: '  Jane Doe EI ' }).OPERATOR_NAME).toBe(
      'Jane Doe EI'
    );
  });

  it('names the environment after the build when none is given', () => {
    expect(publicRuntimeConfig({ NODE_ENV: 'production' }).SENTRY_ENVIRONMENT).toBe('production');
    expect(publicRuntimeConfig({}).SENTRY_ENVIRONMENT).toBe('development');
    expect(publicRuntimeConfig({ SENTRY_ENVIRONMENT: 'staging' }).SENTRY_ENVIRONMENT).toBe(
      'staging'
    );
  });
});

describe('mapTiles', () => {
  it('draws no map without its tiles', () => {
    expect(mapTiles({})).toBeNull();
    expect(mapTiles({ MAP_TILE_URL: '  ' })).toBeNull();
  });

  it('takes the tiles and their credit from the environment', () => {
    expect(
      mapTiles({
        MAP_TILE_URL: 'https://tiles.test/{z}/{x}/{y}.png',
        MAP_TILE_ATTRIBUTION: '© Tiles',
      })
    ).toEqual({ url: 'https://tiles.test/{z}/{x}/{y}.png', attribution: '© Tiles' });
  });
});
