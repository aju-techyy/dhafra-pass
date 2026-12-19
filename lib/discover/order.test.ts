import { expect, it } from "vitest";
import { splitByInterest } from "./order";

const host = (id: string, ...slugs: string[]) => ({
  id,
  categories: slugs.map((slug) => ({
    slug,
    name: { en: slug, ar: slug },
    icon: "palm" as const,
  })),
});
const hosts = [
  host("a", "table"),
  host("b", "crafts"),
  host("c", "crafts", "stories"),
  host("d"),
];
const ids = (list: { id: string }[]) => list.map((h) => h.id).join("");

it("puts the best matches first and loses nobody", () => {
  const { matching, others } = splitByInterest(hosts, ["crafts", "stories"]);
  expect(ids(matching)).toBe("cb");
  expect(ids(others)).toBe("ad");
});

it("keeps the order when nothing was picked", () => {
  const { matching, others } = splitByInterest(hosts, []);
  expect(matching).toEqual([]);
  expect(ids(others)).toBe("abcd");
});
