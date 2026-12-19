import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import { SCENE_MS, SCENES } from "./story";

/** The simulation may never reach the database, not even through a component. */

const ROOT = process.cwd();
const ENTRY = "app/[locale]/demo/page.tsx";
// `import type` disappears when the app is built, so it can't reach anything.
const IMPORT_RE =
  /(?:^|\n)\s*(?:import|export)\s+(?!type\b)(?:[^"';]*?\sfrom\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;

function resolve(from: string, spec: string): string | null {
  const base = spec.startsWith("@/")
    ? path.join(ROOT, spec.slice(2))
    : spec.startsWith(".")
      ? path.resolve(path.dirname(from), spec)
      : null;
  if (!base) return null;
  const file = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]
    .map((end) => base + end)
    .find((f) => existsSync(f) && statSync(f).isFile());
  if (!file) throw new Error(`${from}: can't find ${spec}`);
  return file;
}

function walk() {
  const files = new Set<string>();
  const packages = new Set<string>();
  const queue = [path.join(ROOT, ENTRY)];
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (files.has(file)) continue;
    files.add(file);
    if (!/\.tsx?$/.test(file)) continue;
    for (const m of readFileSync(file, "utf8").matchAll(IMPORT_RE)) {
      const spec = m[1] ?? m[2]!;
      const next = resolve(file, spec);
      if (next) queue.push(next);
      else packages.add(spec);
    }
  }
  const names = [...files].map((f) =>
    path.relative(ROOT, f).replaceAll("\\", "/"),
  );
  return { names, packages: [...packages] };
}

describe("simulation", () => {
  const { names, packages } = walk();

  it("follows the imports into the shared components", () => {
    expect(names).toContain("components/demo/screens.tsx");
    expect(names).toContain("components/messages/thread.tsx");
    expect(names).toContain("components/stamp/stamp.tsx");
  });

  it("never loads anything that can reach the database", () => {
    const data = names.filter(
      (f) =>
        /^lib\/(supabase|actions|auth|try|impact)\//.test(f) ||
        (f.startsWith("lib/data/") && f !== "lib/data/types.ts"),
    );
    expect(data).toEqual([]);
    expect(packages.filter((p) => /supabase|server-only/.test(p))).toEqual([]);
  });

  it("sends nothing itself", () => {
    for (const f of names.filter((n) => /\.tsx?$/.test(n)))
      expect(readFileSync(path.join(ROOT, f), "utf8"), f).not.toMatch(
        /\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|["']use server["']/,
      );
  });

  it("has a caption for every scene in both languages, in about 90 seconds", () => {
    const keys = SCENES.map((s) => s.key).sort();
    expect(Object.keys(en.demo.scenes).sort()).toEqual(keys);
    expect(Object.keys(ar.demo.scenes).sort()).toEqual(keys);
    expect(SCENES.length * SCENE_MS).toBeLessThanOrEqual(100_000);
  });
});
