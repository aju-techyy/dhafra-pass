import type { FormOptions } from "@/lib/data/form-options";
import { pick } from "@/lib/data/types";

export function CategoryPicker({
  categories,
  selected,
  legend,
  error,
  locale,
}: {
  categories: FormOptions["categories"];
  selected?: string[];
  legend: string;
  error?: string | null;
  locale: string;
}) {
  return (
    <fieldset
      className="flex flex-col gap-2"
      aria-describedby={error ? "categories-error" : undefined}
    >
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {categories.map((c) => (
          <label
            key={c.id}
            className="flex min-h-touch items-center gap-3 rounded-lg px-3 ring-1 ring-border has-checked:bg-accent"
          >
            <input
              type="checkbox"
              name="categoryIds"
              value={c.id}
              defaultChecked={selected?.includes(c.id)}
              aria-invalid={error ? true : undefined}
              className="size-5"
            />
            {pick(c.name, locale)}
          </label>
        ))}
      </div>
      {error && (
        <p id="categories-error" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
}
