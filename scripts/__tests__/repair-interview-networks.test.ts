import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NcNetworkSchema } from '@codaco/shared-consts';
import { type Prisma } from '~/lib/db/generated/client';
import {
  repairInterviewNetworks,
  repairNetwork,
} from '~/scripts/repair-interview-networks';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function healthyNetwork() {
  return {
    ego: { _uid: 'ego-1', attributes: { name: 'Ana' } },
    nodes: [{ _uid: 'node-1', type: 'person', attributes: {} }],
    edges: [],
  };
}

function repaired(network: Prisma.JsonValue) {
  const result = repairNetwork(network);
  if (result.status !== 'repaired') {
    throw new Error(`Expected a repair, got ${result.status}`);
  }
  return result;
}

function egoOf(network: Prisma.JsonObject): Prisma.JsonObject {
  const ego = network.ego;
  if (typeof ego !== 'object' || ego === null || Array.isArray(ego)) {
    throw new Error('Repaired network has no ego object');
  }
  return ego;
}

describe('repairNetwork', () => {
  it('replaces a null network with an empty network and a fresh ego id', () => {
    const result = repaired(null);

    expect(result.fixes).toEqual({
      nullNetwork: true,
      renamedAttributes: false,
      regeneratedUid: false,
    });
    expect(result.network.nodes).toEqual([]);
    expect(result.network.edges).toEqual([]);
    expect(egoOf(result.network).attributes).toEqual({});
    expect(egoOf(result.network)._uid).toMatch(UUID);
  });

  it('moves an object-valued _attributes to attributes', () => {
    const result = repaired({
      ...healthyNetwork(),
      ego: { _uid: 'ego-1', _attributes: { name: 'Ana' } },
    });

    expect(result.fixes.renamedAttributes).toBe(true);
    expect(egoOf(result.network)).toEqual({
      _uid: 'ego-1',
      attributes: { name: 'Ana' },
    });
  });

  it.each([
    ['an array', []],
    ['a string', 'x'],
    ['null', null],
  ])('replaces _attributes holding %s with an empty object', (_, value) => {
    const result = repaired({
      ...healthyNetwork(),
      ego: { _uid: 'ego-1', _attributes: value },
    });

    expect(egoOf(result.network)).toEqual({ _uid: 'ego-1', attributes: {} });
  });

  it('gives an ego whose id is "empty" a fresh id', () => {
    const result = repaired({
      ...healthyNetwork(),
      ego: { _uid: 'empty', attributes: { name: 'Ana' } },
    });

    expect(result.fixes).toEqual({
      nullNetwork: false,
      renamedAttributes: false,
      regeneratedUid: true,
    });
    expect(egoOf(result.network)._uid).toMatch(UUID);
    expect(egoOf(result.network).attributes).toEqual({ name: 'Ana' });
  });

  it('applies both ego fixes to one network', () => {
    const result = repaired({
      ...healthyNetwork(),
      ego: { _uid: 'empty', _attributes: [] },
    });

    expect(result.fixes.renamedAttributes).toBe(true);
    expect(result.fixes.regeneratedUid).toBe(true);
  });

  it('keeps nodes, edges and unknown keys untouched', () => {
    const network = {
      ...healthyNetwork(),
      extra: { kept: true },
      ego: { _uid: 'ego-1', _attributes: {} },
    };

    const result = repaired(network);

    expect(result.network.nodes).toEqual(network.nodes);
    expect(result.network.edges).toEqual(network.edges);
    expect(result.network.extra).toEqual({ kept: true });
  });

  it('leaves a healthy network unchanged', () => {
    expect(repairNetwork(healthyNetwork())).toEqual({ status: 'unchanged' });
  });

  it('is idempotent: a repaired network needs no second repair', () => {
    for (const input of [
      null,
      { ...healthyNetwork(), ego: { _uid: 'empty', _attributes: {} } },
    ]) {
      const first = repaired(input);
      expect(repairNetwork(first.network)).toEqual({ status: 'unchanged' });
    }
  });

  it.each([
    ['a string', 'not-a-network'],
    ['an array', []],
    ['a network without an ego', { nodes: [], edges: [] }],
    ['a network whose ego is an array', { ...healthyNetwork(), ego: [] }],
  ])('skips %s', (_, network) => {
    expect(repairNetwork(network)).toEqual({ status: 'skipped' });
  });

  it('produces networks that pass NcNetworkSchema', () => {
    for (const input of [
      null,
      { ...healthyNetwork(), ego: { _uid: 'ego-1', _attributes: [] } },
      { ...healthyNetwork(), ego: { _uid: 'empty', attributes: {} } },
    ]) {
      expect(NcNetworkSchema.safeParse(repaired(input).network).success).toBe(
        true,
      );
    }
  });
});

type UpdateArgs = {
  where: { id: string };
  data: { network: Prisma.JsonObject };
};

type MockPrisma = {
  interview: {
    findMany: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn<(args: UpdateArgs) => Promise<unknown>>>;
  };
};

function makeMockPrisma(): MockPrisma {
  return {
    interview: {
      findMany: vi.fn().mockResolvedValue([]),
      update: vi
        .fn<(args: UpdateArgs) => Promise<unknown>>()
        .mockResolvedValue({}),
    },
  };
}

async function run(prisma: MockPrisma) {
  await repairInterviewNetworks(
    prisma as unknown as Parameters<typeof repairInterviewNetworks>[0],
  );
}

function updatedIds(prisma: MockPrisma): string[] {
  return prisma.interview.update.mock.calls.map(([args]) => args.where.id);
}

describe('repairInterviewNetworks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  it('writes only the rows it repaired', async () => {
    const prisma = makeMockPrisma();
    prisma.interview.findMany.mockResolvedValueOnce([
      { id: 'healthy', network: healthyNetwork() },
      { id: 'null', network: null },
      {
        id: 'legacy',
        network: { ...healthyNetwork(), ego: { _uid: 'x', _attributes: {} } },
      },
    ]);

    await run(prisma);

    expect(updatedIds(prisma)).toEqual(['null', 'legacy']);
  });

  it('gives each "empty" ego its own id', async () => {
    const prisma = makeMockPrisma();
    const emptyEgo = () => ({
      ...healthyNetwork(),
      ego: { _uid: 'empty', attributes: {} },
    });
    prisma.interview.findMany.mockResolvedValueOnce([
      { id: 'a', network: emptyEgo() },
      { id: 'b', network: emptyEgo() },
    ]);

    await run(prisma);

    const uids = prisma.interview.update.mock.calls.map(
      ([args]) => egoOf(args.data.network)._uid,
    );
    expect(uids).toHaveLength(2);
    expect(new Set(uids).size).toBe(2);
  });

  it('logs and skips an unrecognizable row without aborting', async () => {
    const prisma = makeMockPrisma();
    prisma.interview.findMany.mockResolvedValueOnce([
      { id: 'broken', network: 'not-a-network' },
      { id: 'null', network: null },
    ]);

    await run(prisma);

    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining('Skipping interview broken'),
    );
    expect(updatedIds(prisma)).toEqual(['null']);
  });

  it('logs one summary line with the right counts', async () => {
    const prisma = makeMockPrisma();
    prisma.interview.findMany.mockResolvedValueOnce([
      { id: 'healthy', network: healthyNetwork() },
      { id: 'null', network: null },
      {
        id: 'both',
        network: {
          ...healthyNetwork(),
          ego: { _uid: 'empty', _attributes: {} },
        },
      },
      {
        id: 'renamed',
        network: { ...healthyNetwork(), ego: { _uid: 'x', _attributes: {} } },
      },
      { id: 'broken', network: 7 },
    ]);

    await run(prisma);

    expect(console.log).toHaveBeenCalledTimes(1);
    expect(console.log).toHaveBeenCalledWith(
      'Network repair: scanned 5, fixed null networks 1, renamed ego attributes 2, regenerated ego ids 1, skipped 1.',
    );
  });

  it('changes nothing on a second run', async () => {
    const prisma = makeMockPrisma();
    prisma.interview.findMany.mockResolvedValueOnce([
      { id: 'null', network: null },
    ]);
    await run(prisma);

    const written = prisma.interview.update.mock.calls.map(([args]) => ({
      id: args.where.id,
      network: args.data.network,
    }));
    prisma.interview.update.mockClear();
    prisma.interview.findMany.mockResolvedValueOnce(written);

    await run(prisma);

    expect(prisma.interview.update).not.toHaveBeenCalled();
  });

  it('pages through interviews by id until a short batch is returned', async () => {
    const prisma = makeMockPrisma();
    const fullBatch = Array.from({ length: 200 }, (_, i) => ({
      id: `id-${String(i).padStart(3, '0')}`,
      network: healthyNetwork(),
    }));
    prisma.interview.findMany
      .mockResolvedValueOnce(fullBatch)
      .mockResolvedValueOnce([{ id: 'last', network: healthyNetwork() }]);

    await run(prisma);

    expect(prisma.interview.findMany).toHaveBeenCalledTimes(2);
    const secondCall = prisma.interview.findMany.mock.calls[1]?.[0] as {
      cursor?: { id: string };
      skip?: number;
      take?: number;
    };
    expect(secondCall.cursor).toEqual({ id: 'id-199' });
    expect(secondCall.skip).toBe(1);
    expect(secondCall.take).toBe(200);
  });
});
