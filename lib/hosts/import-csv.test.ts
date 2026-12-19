import { describe, expect, it } from "vitest";
import { hostKey, IMPORT_MAX_ROWS, parseCsv, readHostRows } from "./import-csv";

const options = {
  towns: [
    { id: "t-liwa", names: ["liwa", "Liwa", "ليوا"] },
    { id: "t-mz", names: ["madinat-zayed", "Madinat Zayed", "مدينة زايد"] },
  ],
  categories: [
    { id: "c-table", names: ["table", "Al Dhafra's Table", "مائدة الظفرة"] },
    { id: "c-palm", names: ["palm-date", "Palm & Date", "النخلة والتمر"] },
  ],
  existing: new Set([hostKey("Umm Saeed", "t-liwa")]),
};
const HEADER = "name_en,name_ar,town,categories,phone";
const read = (text: string) => {
  const result = readHostRows(text, options);
  if (!result.ok) throw new Error(result.error);
  return result.rows;
};
const errorsOf = (line: string) => read(`${HEADER}\n${line}`)[0].errors;

it("reads quotes, commas and line breaks inside cells", () => {
  expect(parseCsv('a,"b, ""c""\nd",e\r\n1,,3', ",")).toEqual([
    ["a", 'b, "c"\nd', "e"],
    ["1", "", "3"],
  ]);
});

describe("readHostRows", () => {
  it("reads a list, in English or Arabic, with or without a phone", () => {
    const rows = read(
      `\ufeff${HEADER}\r\nMariam,مريم,Liwa,"Al Dhafra’s Table; palm-date",050 123 4567\r\nHamad,حمد,مدينة زايد,النخلة والتمر,\r\n\r\n`,
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      line: 2,
      nameEn: "Mariam",
      nameAr: "مريم",
      townId: "t-liwa",
      categoryIds: ["c-table", "c-palm"],
      phone: "971501234567",
      errors: [],
    });
    expect(rows[1]).toMatchObject({ townId: "t-mz", phone: null, errors: [] });
  });

  it.each([";", "\t"])("finds columns in any order, split by %j", (d) => {
    const [row] = read(
      ["Town", "Categories", "Name AR", "Name EN"].join(d) +
        "\n" +
        ["liwa", "table|palm-date", "مريم", "Mariam"].join(d),
    );
    expect(row).toMatchObject({
      nameEn: "Mariam",
      categoryIds: ["c-table", "c-palm"],
      errors: [],
    });
  });

  it.each([
    [",مريم,Liwa,table,", ["nameEn"]],
    ["Mariam,,Liwa,table,", ["nameAr"]],
    ["Mariam,مريم,Dubai,table,", ["town"]],
    ["Mariam,مريم,Liwa,,", ["categories"]],
    ["Mariam,مريم,Liwa,table;cars,", ["categories"]],
    ["Mariam,مريم,Liwa,table,12", ["phone"]],
    // Excel turns long numbers into this.
    ["Mariam,مريم,Liwa,table,9.71501E+11", ["phone"]],
    [`${"x".repeat(81)},مريم,Liwa,table,`, ["tooLong"]],
    [`${"x".repeat(2000)},مريم,Liwa,table,`, ["tooLong", "nameEn"]],
    ["umm  saeed,أم سعيد,Liwa,table,", ["exists"]],
    ["Mariam", ["nameAr", "town", "categories"]],
  ])("marks %j", (line, errors) => {
    expect(errorsOf(line)).toEqual(errors);
  });

  it("marks the second copy of a row, not the first", () => {
    const rows = read(
      `${HEADER}\nMariam,مريم,Liwa,table,\nMARIAM,مريم,ليوا,table,\nMariam,مريم,Madinat Zayed,table,`,
    );
    expect(rows.map((r) => r.errors)).toEqual([[], ["repeated"], []]);
  });

  it.each([
    ["nothing", "", "empty"],
    ["other text", "hello", "columns"],
    ["only a header", HEADER, "noRows"],
    [
      "too many rows",
      `${HEADER}\n${"Mariam,مريم,Liwa,table,\n".repeat(IMPORT_MAX_ROWS + 1)}`,
      "tooMany",
    ],
  ])("refuses a file with %s", (_what, text, error) => {
    expect(readHostRows(text, options)).toMatchObject({ ok: false, error });
  });

  it("names the missing columns", () => {
    expect(readHostRows("name_en,town\nA,Liwa", options)).toEqual({
      ok: false,
      error: "columns",
      missing: ["name_ar", "categories"],
    });
  });
});
