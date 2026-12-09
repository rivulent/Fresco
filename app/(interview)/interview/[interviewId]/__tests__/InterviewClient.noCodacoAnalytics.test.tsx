/**
 * RIVULENT-FORK: the interview runtime can create its own PostHog client and
 * report to Codaco, separately from Fresco's. The participant page must tell
 * it not to, unconditionally. See RIVULENT_FORK.md.
 */
import { render } from '@testing-library/react';
import type * as Nuqs from 'nuqs';
import { describe, expect, it, vi } from 'vitest';

import type { InterviewPayload } from '@codaco/interview';
import { COMPATIBLE_PROTOCOL_SCHEMA_VERSION } from '@codaco/interview/protocol-schema-version';
import InterviewClient from '~/app/(interview)/interview/[interviewId]/InterviewClient';

const { shell } = vi.hoisted(() => ({ shell: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }),
}));
vi.mock('nuqs', async (importOriginal) => ({
  ...(await importOriginal<typeof Nuqs>()),
  useQueryState: () => [0, vi.fn()],
}));
vi.mock('~/i18n/FrescoI18nProvider', () => ({
  useFrescoLocale: () => ({ locale: 'en' }),
}));
vi.mock('@codaco/interview', () => ({
  Shell: (props: { disableAnalytics?: boolean }) => {
    shell(props);
    return null;
  },
}));

const payload: InterviewPayload = {
  session: {
    id: 'no-codaco-interview',
    startTime: '2026-12-09T00:00:00.000Z',
    finishTime: null,
    exportTime: null,
    lastUpdated: '2026-12-09T00:00:00.000Z',
    network: { ego: { _uid: 'ego', attributes: {} }, nodes: [], edges: [] },
  },
  protocol: {
    id: 'no-codaco-protocol',
    hash: 'hash',
    importedAt: '2026-12-09T00:00:00.000Z',
    name: 'Protocol',
    schemaVersion: COMPATIBLE_PROTOCOL_SCHEMA_VERSION,
    codebook: { ego: { variables: {} }, node: {}, edge: {} },
    assets: [],
    stages: [
      {
        id: 'info',
        type: 'Information',
        label: 'Info',
        title: 'Info',
        items: [],
      },
    ],
  },
};

describe('InterviewClient', () => {
  it('always tells the interview runtime to disable analytics', () => {
    render(
      <InterviewClient
        payload={payload}
        assetUrls={{}}
        initialStep={0}
        initialSyncRevision={0}
        installationId="install-123"
        catalog={{ locale: 'en', messages: {} }}
      />,
    );

    expect(shell).toHaveBeenCalled();
    expect(shell).toHaveBeenLastCalledWith(
      expect.objectContaining({ disableAnalytics: true }),
    );
  });
});
