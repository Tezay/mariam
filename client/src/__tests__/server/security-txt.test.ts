import { afterEach, describe, expect, it, vi } from 'vitest';
import { securityTxt } from '@/pages/public/seo/security-txt';
import { loader } from '@/routes/security-txt';

const answer = () =>
  loader({ request: new Request('https://example.test/.well-known/security.txt') } as never);

describe('security.txt', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('names the contact, for six months from the request', () => {
    const file = securityTxt(
      'support@example.org',
      'https://example.test',
      new Date('2026-12-23T10:00:00Z')
    );
    expect(file.split('\n')).toEqual([
      'Contact: mailto:support@example.org',
      'Expires: 2027-06-23T10:00:00.000Z',
      'Preferred-Languages: fr, en',
      'Canonical: https://example.test/.well-known/security.txt',
      '',
    ]);
  });

  it('is none without an address to write to', () => {
    vi.stubEnv('SUPPORT_EMAIL', '');
    expect(answer().status).toBe(404);
  });
});
