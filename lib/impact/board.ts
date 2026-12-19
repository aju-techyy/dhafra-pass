import { z } from "zod";
import type { Bilingual } from "@/lib/data/types";

// The public board: totals only, from the database function impact_board()
// (0010). Used on the server, in the browser and for the CSV file.

/** Realtime channel and event. The message is empty: it only says "look again". */
export const IMPACT_CHANNEL = "impact";
export const IMPACT_EVENT = "stamp";

const count = z.number().int().min(0);

const rowSchema = z
  .object({
    slug: z.string(),
    name_en: z.string(),
    name_ar: z.string(),
    people: count,
    stamps: count,
  })
  .transform((r) => ({
    slug: r.slug,
    name: { en: r.name_en, ar: r.name_ar } as Bilingual,
    people: r.people,
    stamps: r.stamps,
  }));

const boardSchema = z
  .object({
    sample: z.boolean(),
    has_real: z.boolean(),
    totals: z.object({
      stamps: count,
      synced_later: count,
      people: count,
      visitors: count,
      returning_visitors: count,
      young_hosts: count,
      stories_heard: count,
    }),
    towns: z.array(rowSchema),
    categories: z.array(rowSchema),
    events: z.array(rowSchema),
    recent: z.array(
      z
        .object({
          host: z.string(),
          name_en: z.string(),
          name_ar: z.string(),
          town_en: z.string(),
          town_ar: z.string(),
          at: z.string(),
        })
        .transform((r) => ({
          host: r.host,
          name: { en: r.name_en, ar: r.name_ar } as Bilingual,
          town: { en: r.town_en, ar: r.town_ar } as Bilingual,
          at: Date.parse(r.at),
        })),
    ),
  })
  .transform(({ has_real, ...b }) => ({ ...b, hasReal: has_real }));

export type ImpactBoardData = z.infer<typeof boardSchema>;
export type ImpactRow = ImpactBoardData["towns"][number];

/** null = not what we expect, so the board keeps what it was showing. */
export function parseBoard(value: unknown): ImpactBoardData | null {
  const parsed = boardSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/**
 * A cell that is safe to open in Excel: quoted when needed, and text that starts
 * like a formula gets an apostrophe so it is never run.
 */
export function csvCell(value: string | number): string {
  if (typeof value === "number") return String(value);
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",;\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** One row per number, so it filters well in a spreadsheet. Totals only. */
export function boardCsv(board: ImpactBoardData): string {
  const data = board.sample ? "sample" : "real";
  const rows: (string | number)[][] = [
    ["data", "group", "name_en", "name_ar", "measure", "value"],
  ];
  for (const [measure, value] of Object.entries(board.totals))
    rows.push([data, "total", "", "", measure, value]);
  for (const [group, list] of [
    ["town", board.towns],
    ["category", board.categories],
    ["event", board.events],
  ] as const)
    for (const r of list) {
      rows.push([data, group, r.name.en, r.name.ar, "people", r.people]);
      rows.push([data, group, r.name.en, r.name.ar, "stamps", r.stamps]);
    }
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
