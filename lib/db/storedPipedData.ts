// RIVULENT-FORK: piped text. See RIVULENT_FORK.md.
import { z } from 'zod/mini';

/**
 * Piped-in data for {{key}} text substitution in prompts, form labels and
 * information screens (implemented in the vendored @codaco/interview fork).
 *
 * Written by the Network into the `Interview.pipedData` column when it creates
 * an interview, and injected into `session.network.pipedData` when the
 * interview loads — the only place the interview engine reads it from.
 */
export const PipedDataSchema = z.record(
  z.string(),
  z.union([z.string(), z.number(), z.boolean(), z.null()]),
);

export type PipedData = z.infer<typeof PipedDataSchema>;

const StoredPipedDataSchema = z.nullable(PipedDataSchema);

/**
 * Parse the piped data an interview row holds. A database `null` means the
 * interview has none, which is a success.
 *
 * There is deliberately no fallback, as in `parseStoredInterviewSession`:
 * piped ego values can drive skip logic, so opening the interview without them
 * would silently take the wrong branch. Every caller must refuse to go on
 * instead.
 */
export function parseStoredPipedData(value: unknown) {
  return StoredPipedDataSchema.safeParse(value);
}
