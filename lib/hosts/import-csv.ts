import { normalisePhone } from "@/lib/pairing/phone";
import { cleanText } from "@/lib/validation";

// Reads an organiser's list of hosts (CSV from Excel or Google Sheets) and
// checks every row. Pure, so the rules are tested without a database.

export const IMPORT_COLUMNS = [
  "name_en",
  "name_ar",
  "town",
  "categories",
  "phone",
] as const;
type Column = (typeof IMPORT_COLUMNS)[number];
export const IMPORT_MAX_ROWS = 200;
export const IMPORT_MAX_CHARS = 200_000;

export type ImportRowError =
  | "nameEn"
  | "nameAr"
  | "tooLong"
  | "town"
  | "categories"
  | "phone"
  | "repeated"
  | "exists";

export type ImportRow = {
  /** Row number, counting the header as 1, as a spreadsheet does. */
  line: number;
  nameEn: string;
  nameAr: string;
  /** As written in the file, so a mistake can be found. */
  town: string;
  categories: string;
  phoneText: string;
  townId: string | null;
  categoryIds: string[];
  phone: string | null;
  errors: ImportRowError[];
};

export type ImportFileError = "empty" | "columns" | "tooMany" | "noRows";

export type ImportResult =
  | { ok: true; rows: ImportRow[] }
  | { ok: false; error: ImportFileError; missing: string[] };

/** A town or category, with every name it may be written as. */
export type ImportChoice = { id: string; names: string[] };

/** Splits CSV text into rows of cells. Quoted cells may hold anything. */
export function parseCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === delimiter) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length > 0) rows.push([...row, cell]);
  return rows;
}

/** Excel writes ; instead of , in some countries, and copied cells use tabs. */
function findDelimiter(text: string): string {
  const header = text.split(/[\r\n]/, 1)[0];
  const count = (d: string) => header.split(d).length;
  return [",", ";", "\t"].reduce((a, b) => (count(b) > count(a) ? b : a));
}

/** "  Al Dhafra’s  Table " and "al dhafra's table" are the same. */
function simplify(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[’‘`]/g, "'")
    .replace(/[\s_-]+/g, " ")
    .trim()
    .toLowerCase();
}

function finder(choices: ImportChoice[]) {
  const ids = new Map(
    choices.flatMap((c) => c.names.map((n) => [simplify(n), c.id] as const)),
  );
  return (text: string): string | null => ids.get(simplify(text)) ?? null;
}

/** Name and town together say whether two rows are the same host. */
export const hostKey = (nameEn: string, townId: string) =>
  `${simplify(nameEn)}|${townId}`;

const cellText = cleanText(1000);

export function readHostRows(
  text: string,
  options: {
    towns: ImportChoice[];
    categories: ImportChoice[];
    /** hostKey() of the hosts there already are. */
    existing: Set<string>;
  },
): ImportResult {
  const fail = (error: ImportFileError, missing: string[] = []) =>
    ({ ok: false, error, missing }) as const;

  const clean = text.replace(/^\ufeff/, "").trimStart();
  if (!clean) return fail("empty");
  const [header, ...body] = parseCsv(clean, findDelimiter(clean));

  const index = new Map<string, number>();
  header.forEach((h, i) => {
    const key = simplify(h).replaceAll(" ", "_");
    if (!index.has(key)) index.set(key, i);
  });
  const missing = IMPORT_COLUMNS.filter((c) => c !== "phone" && !index.has(c));
  if (missing.length > 0) return fail("columns", missing);

  const filled = body
    .map((cells, i) => ({ cells, line: i + 2 }))
    .filter(({ cells }) => cells.some((c) => c.trim()));
  if (filled.length === 0) return fail("noRows");
  if (filled.length > IMPORT_MAX_ROWS) return fail("tooMany");

  const findTown = finder(options.towns);
  const findCategory = finder(options.categories);
  const seen = new Set<string>();

  return {
    ok: true,
    rows: filled.map(({ cells, line }) => {
      const errors: ImportRowError[] = [];
      const read = (column: Column, max = 1000) => {
        const parsed = cellText.safeParse(cells[index.get(column) ?? -1] ?? "");
        const value = parsed.success ? parsed.data.replace(/\s+/g, " ") : "";
        if (
          (!parsed.success || value.length > max) &&
          !errors.includes("tooLong")
        )
          errors.push("tooLong");
        return value;
      };
      const nameEn = read("name_en", 80);
      const nameAr = read("name_ar", 80);
      const town = read("town");
      const categories = read("categories");
      const phoneText = read("phone");

      if (!nameEn) errors.push("nameEn");
      if (!nameAr) errors.push("nameAr");

      const townId = findTown(town);
      if (!townId) errors.push("town");

      // "Palm & Date; The Sands", or split by | or a comma.
      const found = categories
        .split(/[;|,،؛]/)
        .filter((c) => c.trim())
        .map(findCategory);
      if (found.length === 0 || found.includes(null)) errors.push("categories");

      const phone = phoneText ? normalisePhone(phoneText) : null;
      if (phoneText && !phone) errors.push("phone");

      if (nameEn && townId) {
        const key = hostKey(nameEn, townId);
        if (options.existing.has(key)) errors.push("exists");
        else if (seen.has(key)) errors.push("repeated");
        seen.add(key);
      }
      return {
        line,
        nameEn: nameEn.slice(0, 100),
        nameAr: nameAr.slice(0, 100),
        town: town.slice(0, 100),
        categories: categories.slice(0, 300),
        phoneText: phoneText.slice(0, 40),
        townId,
        categoryIds: [
          ...new Set(found.filter((id): id is string => id !== null)),
        ],
        phone,
        errors,
      };
    }),
  };
}
