import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

/**
 * Joining passports deletes the temporary one, and the database then deletes
 * everything that belonged to it. So every table with a visitor_id must be moved
 * first. The list is read from the migrations, so a new table can't be missed.
 */

// Worked out again from what was moved, or only used for rate limits.
const NOT_MOVED = [
  "claim_attempts",
  "visitor_collections",
  "visitor_achievements",
];

it("moves every table that belongs to a visitor", () => {
  const folder = join(process.cwd(), "supabase/migrations");
  const sql = readdirSync(folder)
    .map((f) => readFileSync(join(folder, f), "utf8"))
    .join("\n");
  const tables = [
    ...sql.matchAll(
      /create table if not exists public\.(\w+) \(([\s\S]*?)\n\);/g,
    ),
  ]
    .filter(([, , columns]) => /^\s*visitor_id uuid/m.test(columns))
    .map(([, name]) => name)
    .filter((name) => !NOT_MOVED.includes(name));
  expect(tables).toEqual(
    expect.arrayContaining(["stamps", "follows", "story_listens"]),
  );

  const code = readFileSync(
    join(process.cwd(), "lib/passport/join-passports.ts"),
    "utf8",
  );
  for (const table of tables) expect(code, table).toContain(`"${table}"`);
});
