/**
 * Validation for data arriving from the outside world (the browser, or anyone
 * who calls our API directly). TypeScript only checks types while we write
 * code; at runtime a request could contain anything, so we check its shape here
 * with zod before the engine or the database ever sees it.
 */
import { z } from "zod";

const MAX_CENTS = 10_000_000_000; // $100 million: far beyond any real group expense
const MAX_WEIGHT = 1_000_000;

const cents = z.number().int().min(0).max(MAX_CENTS);
const weight = z.number().min(0).max(MAX_WEIGHT);
const personName = z.string().trim().min(1, "Every person needs a name").max(40);
const title = z.string().trim().max(80);
const personIndex = z.number().int().min(0).max(19);

const weightedSchema = z.object({
  kind: z.literal("weighted"),
  title,
  preset: z.enum(["rooms", "nights", "miles", "custom"]),
  people: z.array(z.object({ name: personName, weight })).min(2).max(20),
  totalCents: cents,
  paidBy: personIndex,
});

const itemizedSchema = z.object({
  kind: z.literal("itemized"),
  title,
  people: z.array(personName).min(2).max(20),
  items: z
    .array(
      z.object({
        name: z.string().trim().max(60),
        priceCents: cents,
        assignments: z.array(z.object({ person: personIndex, weight })).max(20),
      }),
    )
    .min(1)
    .max(100),
  taxCents: cents,
  tipCents: cents,
  feesCents: cents,
  paidBy: personIndex,
});

/** The shape of a split that we are willing to calculate and save. */
export const splitInputSchema = z.discriminatedUnion("kind", [weightedSchema, itemizedSchema]);

export type ParsedSplitInput = z.infer<typeof splitInputSchema>;
