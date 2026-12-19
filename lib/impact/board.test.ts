import { describe, expect, it } from "vitest";
import { boardCsv, csvCell, parseBoard } from "./board";

const row = (slug: string, people: number, stamps: number) => ({
  slug,
  name_en: slug,
  name_ar: "ليوا",
  people,
  stamps,
});
const raw = {
  sample: true,
  has_real: false,
  totals: {
    stamps: 4,
    synced_later: 1,
    people: 3,
    visitors: 2,
    returning_visitors: 1,
    young_hosts: 1,
    stories_heard: 2,
  },
  towns: [row("liwa", 2, 3)],
  categories: [row("Palm, Date", 1, 1)],
  events: [],
  recent: [
    {
      host: "umm-saeed",
      name_en: "Umm Saeed",
      name_ar: "أم سعيد",
      town_en: "Liwa",
      town_ar: "ليوا",
      at: "2026-12-19T06:00:00+00:00",
    },
  ],
};

describe("parseBoard", () => {
  it("reads what the database sends", () => {
    const board = parseBoard(raw);
    expect(board?.totals.stamps).toBe(4);
    expect(board?.hasReal).toBe(false);
    expect(board?.towns[0].name).toEqual({ en: "liwa", ar: "ليوا" });
    expect(board?.recent[0].at).toBe(Date.UTC(2026, 11, 19, 6));
  });

  it.each([null, {}, { ...raw, totals: { stamps: "4" } }])(
    "refuses anything else",
    (value) => expect(parseBoard(value)).toBeNull(),
  );
});

describe("boardCsv", () => {
  const csv = boardCsv(parseBoard(raw)!);

  it("says on every row that it is sample data", () => {
    const [header, ...rows] = csv.trim().split("\r\n");
    expect(header).toBe("data,group,name_en,name_ar,measure,value");
    expect(rows).toHaveLength(7 + 2 + 2);
    expect(rows.every((r) => r.startsWith("sample,"))).toBe(true);
    expect(rows).toContain("sample,total,,,returning_visitors,1");
    expect(rows).toContain('sample,category,"Palm, Date",ليوا,people,1');
  });

  it("has totals only: no hosts and no times", () => {
    expect(csv).not.toContain("Saeed");
    expect(csv).not.toContain("2026");
  });
});

it("never lets a name run as a spreadsheet formula", () => {
  expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
  expect(csvCell("+1")).toBe("'+1");
  expect(csvCell(-1)).toBe("-1");
});
