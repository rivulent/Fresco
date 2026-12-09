/**
 * RIVULENT-FORK: this fork must never send analytics or error reports to
 * Codaco, the upstream Network Canvas maintainers. See RIVULENT_FORK.md.
 *
 * Unlike upstream's analytics tests, nothing here mocks `~/fresco.config` or
 * `@codaco/shared-consts`: these tests run against the destination the
 * shipped image is actually configured with. No setting, environment variable
 * or stored value may turn analytics back on.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  POSTHOG_API_KEY as CODACO_POSTHOG_API_KEY,
  POSTHOG_HOST as CODACO_POSTHOG_HOST,
} from '@codaco/shared-consts';

const { mockEnv, mockFindUnique, MockPostHogNode, mockPosthogJsInit } =
  vi.hoisted(() => ({
    mockEnv: {} as { DISABLE_ANALYTICS?: boolean; INSTALLATION_ID?: string },
    mockFindUnique: vi.fn(),
    MockPostHogNode: vi.fn(),
    mockPosthogJsInit: vi.fn(),
  }));

vi.mock('server-only', () => ({}));

vi.mock('~/env', () => ({ env: mockEnv }));

vi.mock('~/lib/db', () => ({
  prisma: { appSettings: { findUnique: mockFindUnique } },
}));

vi.mock('~/lib/cache', () => ({ safeCacheTag: vi.fn() }));

vi.mock('next/cache', () => ({ cacheLife: vi.fn() }));

vi.mock('next/server', () => ({ connection: () => Promise.resolve() }));

vi.mock('next/navigation', () => ({ redirect: vi.fn() }));

vi.mock('next/headers', () => ({ headers: () => Promise.resolve(new Headers()) }));

vi.mock('posthog-node', () => ({ PostHog: MockPostHogNode }));

vi.mock('posthog-js', () => ({
  default: {
    init: mockPosthogJsInit,
    register: vi.fn(),
    identify: vi.fn(),
    opt_in_capturing: vi.fn(),
    opt_out_capturing: vi.fn(),
    capture: vi.fn(),
    captureException: vi.fn(),
    shutdown: vi.fn(),
    stopSessionRecording: vi.fn(),
  },
}));

describe('isCodacoAnalyticsDestination', () => {
  it("recognises Codaco's relay and project key", async () => {
    const { isCodacoAnalyticsDestination } = await import(
      '~/lib/rivulent/codacoAnalytics'
    );

    expect(
      isCodacoAnalyticsDestination(CODACO_POSTHOG_API_KEY, CODACO_POSTHOG_HOST),
    ).toBe(true);
  });

  it("recognises Codaco's project key sent straight to PostHog", async () => {
    const { isCodacoAnalyticsDestination } = await import(
      '~/lib/rivulent/codacoAnalytics'
    );

    expect(
      isCodacoAnalyticsDestination(
        CODACO_POSTHOG_API_KEY,
        'https://us.i.posthog.com',
      ),
    ).toBe(true);
  });

  it('recognises any networkcanvas.com host, whatever the key', async () => {
    const { isCodacoAnalyticsDestination } = await import(
      '~/lib/rivulent/codacoAnalytics'
    );

    expect(
      isCodacoAnalyticsDestination(
        'phc_someone_else',
        'https://another-relay.networkcanvas.com',
      ),
    ).toBe(true);
    expect(
      isCodacoAnalyticsDestination(
        'phc_someone_else',
        'https://networkcanvas.com',
      ),
    ).toBe(true);
  });

  it('treats a host it cannot parse as Codaco, failing closed', async () => {
    const { isCodacoAnalyticsDestination } = await import(
      '~/lib/rivulent/codacoAnalytics'
    );

    expect(isCodacoAnalyticsDestination('phc_someone_else', 'not a url')).toBe(
      true,
    );
  });

  it('does not flag an unrelated destination', async () => {
    const { isCodacoAnalyticsDestination } = await import(
      '~/lib/rivulent/codacoAnalytics'
    );

    expect(
      isCodacoAnalyticsDestination(
        'phc_someone_else',
        'https://analytics.example.org',
      ),
    ).toBe(false);
    expect(
      isCodacoAnalyticsDestination(
        'phc_someone_else',
        'https://notnetworkcanvas.com',
      ),
    ).toBe(false);
  });
});

describe('the shipped configuration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
    delete mockEnv.DISABLE_ANALYTICS;
    mockEnv.INSTALLATION_ID = 'install-123';
    // The stored setting says analytics are on, as it does by default.
    mockFindUnique.mockResolvedValue({ key: 'disableAnalytics', value: 'false' });
  });

  it("points at Codaco, so every guard below is live", async () => {
    const { POSTHOG_API_KEY, POSTHOG_PROXY_HOST } = await import(
      '~/fresco.config'
    );
    const { isCodacoAnalyticsDestination } = await import(
      '~/lib/rivulent/codacoAnalytics'
    );

    expect(isCodacoAnalyticsDestination(POSTHOG_API_KEY, POSTHOG_PROXY_HOST)).toBe(
      true,
    );
  });

  it('reports analytics disabled to the app, whatever the setting says', async () => {
    const { getDisableAnalytics } = await import('~/queries/appSettings');

    await expect(getDisableAnalytics()).resolves.toBe(true);
  });

  it('reports analytics disabled to the instrumentation hooks, whatever the setting says', async () => {
    const { isAnalyticsDisabledUncached } = await import(
      '~/lib/posthog-server'
    );

    await expect(isAnalyticsDisabledUncached()).resolves.toBe(true);
  });

  it('refuses to construct the server client', async () => {
    const { getPostHogServer } = await import('~/lib/posthog-server');

    expect(() => getPostHogServer()).toThrow(/Codaco/);
    expect(MockPostHogNode).not.toHaveBeenCalled();
  });

  it('sends nothing from server-side capture', async () => {
    const { captureEvent, captureException } = await import(
      '~/lib/posthog-server'
    );

    await captureEvent('Protocol Installed', { protocol: 'a protocol' });
    await captureException(new Error('boom'));

    expect(MockPostHogNode).not.toHaveBeenCalled();
  });

  it('never initialises posthog-js in the browser, even when told to start', async () => {
    const { captureClientEvent, startPostHog } = await import(
      '~/lib/posthog-client'
    );

    await startPostHog('install-123');
    captureClientEvent('anything');

    expect(mockPosthogJsInit).not.toHaveBeenCalled();
  });
});
