/* eslint-disable no-console */
import { randomUUID } from 'node:crypto';

import { type Prisma } from '~/lib/db/generated/client';

/**
 * RIVULENT-FORK: repairs stored interview networks that Fresco 4.3 refuses to
 * open. Interview data is now validated against `NcNetworkSchema` when it is
 * read, so a row that 4.2.0 quietly showed as empty now refuses to open,
 * declines every sync and stops exports. Three shapes exist in the fork's
 * data:
 *
 * - `network` is JSON `null`. 4.2.0 showed these participants an empty network,
 *   so nothing was saved and an empty network loses nothing.
 * - The ego carries `_attributes` instead of `attributes`, as Network wrote it
 *   before its fix (DEV-23948).
 * - The ego `_uid` is `"empty"`, the id 4.2.0 gave the empty network it fell
 *   back to. Each one gets its own id so exports can be joined on it.
 *
 * Runs at startup inside the data-migration transaction, never as a Prisma
 * migration: `setup-database.ts` only runs `prisma migrate deploy` when the
 * schema differs, so a data-only migration would never run.
 *
 * Writes the stored JSON with only the ego changed, never the schema-parsed
 * output, which would drop any key the schema does not know.
 */

type RepairFixes = {
  nullNetwork: boolean;
  renamedAttributes: boolean;
  regeneratedUid: boolean;
};

export type RepairResult =
  | { status: 'unchanged' }
  | { status: 'skipped' }
  | { status: 'repaired'; network: Prisma.JsonObject; fixes: RepairFixes };

const EMPTY_EGO_UID = 'empty';

function isJsonObject(
  value: Prisma.JsonValue | undefined,
): value is Prisma.JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function repairNetwork(network: Prisma.JsonValue): RepairResult {
  if (network === null) {
    return {
      status: 'repaired',
      network: {
        ego: { _uid: randomUUID(), attributes: {} },
        nodes: [],
        edges: [],
      },
      fixes: {
        nullNetwork: true,
        renamedAttributes: false,
        regeneratedUid: false,
      },
    };
  }

  if (!isJsonObject(network) || !isJsonObject(network.ego)) {
    return { status: 'skipped' };
  }

  const ego: Prisma.JsonObject = { ...network.ego };
  const fixes: RepairFixes = {
    nullNetwork: false,
    renamedAttributes: false,
    regeneratedUid: false,
  };

  if ('_attributes' in ego && !('attributes' in ego)) {
    const legacy = ego._attributes;
    ego.attributes = isJsonObject(legacy) ? legacy : {};
    delete ego._attributes;
    fixes.renamedAttributes = true;
  }

  if (ego._uid === EMPTY_EGO_UID) {
    ego._uid = randomUUID();
    fixes.regeneratedUid = true;
  }

  if (!fixes.renamedAttributes && !fixes.regeneratedUid) {
    return { status: 'unchanged' };
  }

  return { status: 'repaired', network: { ...network, ego }, fixes };
}

const BATCH_SIZE = 200;

/**
 * Repair every stored interview network, in batches by id. Idempotent: a
 * repaired network needs no second repair, and rows that need nothing are read
 * but not written. A row whose network is neither `null` nor an object with an
 * ego object is logged and left alone rather than invented.
 */
export async function repairInterviewNetworks(
  prisma: Prisma.TransactionClient,
): Promise<void> {
  let cursor: string | undefined;
  let scanned = 0;
  let nullNetworks = 0;
  let renamedAttributes = 0;
  let regeneratedUids = 0;
  let skipped = 0;

  for (;;) {
    const batch = await prisma.interview.findMany({
      take: BATCH_SIZE,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      orderBy: { id: 'asc' },
      select: { id: true, network: true },
    });

    if (batch.length === 0) break;

    for (const row of batch) {
      scanned++;
      const result = repairNetwork(row.network);

      if (result.status === 'skipped') {
        console.warn(
          `Skipping interview ${row.id}: network is not an object with an ego.`,
        );
        skipped++;
        continue;
      }

      if (result.status === 'unchanged') continue;

      await prisma.interview.update({
        where: { id: row.id },
        data: { network: result.network },
      });

      if (result.fixes.nullNetwork) nullNetworks++;
      if (result.fixes.renamedAttributes) renamedAttributes++;
      if (result.fixes.regeneratedUid) regeneratedUids++;
    }

    cursor = batch[batch.length - 1]?.id;
    if (batch.length < BATCH_SIZE) break;
  }

  console.log(
    `Network repair: scanned ${scanned}, fixed null networks ${nullNetworks}, ` +
      `renamed ego attributes ${renamedAttributes}, ` +
      `regenerated ego ids ${regeneratedUids}, skipped ${skipped}.`,
  );
}
