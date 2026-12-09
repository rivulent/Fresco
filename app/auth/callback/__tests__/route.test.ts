import { type JWTPayload } from 'jose';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { jwtVerifyMock, createSessionCookieMock, prismaMock } = vi.hoisted(
  () => ({
    jwtVerifyMock: vi.fn(),
    createSessionCookieMock: vi.fn(),
    prismaMock: {
      usedNonce: {
        findUnique: vi.fn(),
        create: vi.fn(),
        deleteMany: vi.fn(),
      },
      user: {
        findFirst: vi.fn(),
        create: vi.fn(),
      },
    },
  }),
);

// The signature check is jose's; these tests cover what the route does with
// the verified payload and the redirect it is asked for.
vi.mock('jose', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, jwtVerify: jwtVerifyMock };
});
vi.mock('~/env', () => ({ env: { SSO_TOKEN_SECRET: 'test-secret' } }));
vi.mock('~/lib/db', () => ({ prisma: prismaMock }));
vi.mock('~/lib/activityFeed', () => ({ addEvent: vi.fn() }));
vi.mock('~/lib/auth/session', () => ({
  createSessionCookie: createSessionCookieMock,
}));

import { GET } from '../route';

function callback(payload: JWTPayload, redirect?: string): Promise<Response> {
  jwtVerifyMock.mockResolvedValue({ payload });
  const url = new URL('http://fresco.test/auth/callback');
  url.searchParams.set('token', 'signed-token');
  if (redirect !== undefined) url.searchParams.set('redirect', redirect);
  return GET(new NextRequest(url));
}

const VALID_CLAIMS = { sub: 'network-user-1', name: 'Ana', nonce: 'n-1' };

describe('SSO callback route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    prismaMock.usedNonce.findUnique.mockResolvedValue(null);
    prismaMock.usedNonce.create.mockResolvedValue({});
    prismaMock.user.findFirst.mockResolvedValue({
      id: 'user-1',
      username: 'Ana',
    });
  });

  it('redirects to the dashboard when no redirect is given', async () => {
    const response = await callback(VALID_CLAIMS);

    expect(response.headers.get('location')).toBe(
      'http://fresco.test/dashboard',
    );
    expect(createSessionCookieMock).toHaveBeenCalledWith('user-1');
  });

  it('keeps a same-origin path', async () => {
    const response = await callback(VALID_CLAIMS, '/dashboard/protocols');

    expect(response.headers.get('location')).toBe(
      'http://fresco.test/dashboard/protocols',
    );
  });

  it.each([
    ['an absolute URL', 'https://evil.example/phish'],
    ['a protocol-relative URL', '//evil.example/phish'],
    ['a backslash-prefixed URL', '/\\evil.example/phish'],
    ['a relative path without a leading slash', 'evil.example'],
  ])('falls back to the dashboard for %s', async (_, redirect) => {
    const response = await callback(VALID_CLAIMS, redirect);

    expect(response.headers.get('location')).toBe(
      'http://fresco.test/dashboard',
    );
  });

  it.each([
    ['without sub', { name: 'Ana', nonce: 'n-1' }],
    ['without nonce', { sub: 'network-user-1', name: 'Ana' }],
    ['whose nonce is not a string', { sub: 'network-user-1', nonce: 42 }],
    ['whose name is not a string', { ...VALID_CLAIMS, name: ['Ana'] }],
  ])('refuses a token %s', async (_, claims) => {
    const response = await callback(claims);

    expect(response.headers.get('location')).toBe(
      'http://fresco.test/signin?error=invalid_token',
    );
    expect(createSessionCookieMock).not.toHaveBeenCalled();
  });
});
