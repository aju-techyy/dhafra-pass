import { z } from "zod";

// Rule types for collections and achievements (BUILD_SPEC §5). Rules are stored
// as jsonb, so they are validated here before the engine uses them.

const min = z.number().int().min(1).max(1000);
const slug = z.string().min(1).max(80);

export const ruleSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("distinct_hosts"),
    min,
    category: slug.optional(),
  }),
  z.object({ type: z.literal("all_towns") }),
  z.object({ type: z.literal("distinct_towns"), min }),
  z.object({
    type: z.literal("event_stamps"),
    // One event, or several stages of the same festival.
    event: z.union([slug, z.array(slug).min(1).max(20)]),
    min,
  }),
  z.object({ type: z.literal("curated"), min }),
  z.object({ type: z.literal("stories_heard"), min }),
  z.object({ type: z.literal("confirmed_purchases"), min }),
  z.object({ type: z.literal("events_attended"), min }),
  z.object({ type: z.literal("young_hosts"), min }),
  z.object({ type: z.literal("category_count"), min }),
]);

export type Rule = z.infer<typeof ruleSchema>;

/** null = not a valid rule; the collection or achievement is skipped. */
export function parseRule(value: unknown): Rule | null {
  const parsed = ruleSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
