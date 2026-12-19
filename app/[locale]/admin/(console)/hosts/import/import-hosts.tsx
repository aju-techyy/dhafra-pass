"use client";

import { Check, Download, FileUp } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import {
  importHosts,
  previewHosts,
  type ImportDone,
} from "@/lib/actions/admin-import";
import { attempt } from "@/lib/attempt";
import { downloadCsv } from "@/lib/download-csv";
import { pick } from "@/lib/data/types";
import {
  IMPORT_COLUMNS,
  IMPORT_MAX_CHARS,
  IMPORT_MAX_ROWS,
  type ImportRow,
} from "@/lib/hosts/import-csv";
import { cn } from "@/lib/utils";
import { PairDialog } from "../pair-dialog";

const TABLE = [
  "line",
  "nameEn",
  "nameAr",
  "town",
  "categories",
  "phone",
  "result",
] as const;

/** File → every row checked → add the good ones → pair their phones. */
export function ImportHosts({
  towns,
  categories,
}: {
  towns: string[];
  categories: string[];
}) {
  const t = useTranslations("admin.import");
  const fileId = useId();
  const [busy, startWork] = useTransition();
  const [text, setText] = useState("");
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<ImportDone | null>(null);

  const explain = (code: string, missing: string[] = []) =>
    setError(
      t(`errors.${code}` as "errors.failed", {
        max: IMPORT_MAX_ROWS,
        columns: missing.join(", "),
      }),
    );

  function choose(file: File) {
    setRows(null);
    setError(null);
    startWork(async () => {
      let content: string;
      try {
        // Refuses other encodings, which would garble the Arabic names.
        content = new TextDecoder("utf-8", { fatal: true }).decode(
          await file.arrayBuffer(),
        );
      } catch {
        return explain("encoding");
      }
      if (content.length > IMPORT_MAX_CHARS) return explain("tooMany");
      const result = await attempt(() => previewHosts({ text: content }));
      if (!result.ok)
        return explain(result.error, "missing" in result ? result.missing : []);
      setText(content);
      setRows(result.rows);
    });
  }

  function add() {
    setError(null);
    startWork(async () => {
      const result = await attempt(() => importHosts({ text }));
      if (!result.ok) return explain(result.error);
      setDone(result);
    });
  }

  if (done) return <Imported done={done} />;

  const good = rows?.filter((r) => r.errors.length === 0).length ?? 0;
  const bad = (rows?.length ?? 0) - good;

  return (
    <div className="flex flex-col gap-5">
      <dl className="flex flex-col gap-3 rounded-2xl bg-card p-4 text-sm ring-1 ring-border">
        <div>
          <dt className="font-semibold">{t("columns")}</dt>
          <dd>
            <bdi dir="ltr" className="font-mono">
              {IMPORT_COLUMNS.join(", ")}
            </bdi>
          </dd>
          <dd className="text-muted-foreground">{t("columnsHint")}</dd>
        </div>
        <div>
          <dt className="font-semibold">{t("towns")}</dt>
          <dd className="text-muted-foreground">{towns.join(" · ")}</dd>
        </div>
        <div>
          <dt className="font-semibold">{t("categories")}</dt>
          <dd className="text-muted-foreground">{categories.join(" · ")}</dd>
        </div>
      </dl>

      <div className="flex flex-wrap gap-2">
        <label
          htmlFor={fileId}
          className={cn(
            buttonVariants({
              size: "lg",
              variant: rows ? "outline" : "default",
              className: "min-h-12 cursor-pointer px-5",
            }),
            "has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
            busy && "pointer-events-none opacity-50",
          )}
        >
          <FileUp aria-hidden="true" />
          {rows ? t("chooseOther") : t("choose")}
          <input
            id={fileId}
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = ""; // so the corrected file can be chosen again
              if (file) choose(file);
            }}
          />
        </label>
        <Button
          size="lg"
          variant="ghost"
          className="min-h-12 px-5"
          onClick={() =>
            downloadCsv(
              "dhafra-pass-hosts.csv",
              `${IMPORT_COLUMNS.join(",")}\r\n`,
            )
          }
        >
          <Download aria-hidden="true" />
          {t("template")}
        </Button>
      </div>

      {busy && !rows && <p role="status">{t("checking")}</p>}
      {error && (
        <p role="alert" className="font-medium text-destructive">
          {error}
        </p>
      )}

      {rows && (
        <>
          <p role="status" className="font-semibold">
            {t("ready", { count: good })}
            {bad > 0 && (
              <span className="text-destructive">
                {" · "}
                {t("problems", { count: bad })}
              </span>
            )}
          </p>
          <Preview rows={rows} />
          {good > 0 && (
            <Button
              size="lg"
              className="min-h-12 self-start px-6"
              disabled={busy}
              onClick={add}
            >
              {busy ? t("adding") : t("add", { count: good })}
            </Button>
          )}
        </>
      )}
    </div>
  );
}

function Preview({ rows }: { rows: ImportRow[] }) {
  const t = useTranslations("admin.import");
  return (
    <div className="overflow-x-auto rounded-2xl bg-card ring-1 ring-border">
      <table className="w-full min-w-3xl text-sm" data-testid="import-preview">
        <thead>
          <tr className="border-b text-muted-foreground">
            {TABLE.map((c) => (
              <th key={c} scope="col" className="p-3 text-start font-medium">
                {t(`table.${c}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr
              key={r.line}
              className={cn(r.errors.length > 0 && "bg-destructive/5")}
              data-ok={r.errors.length === 0}
            >
              <td className="p-3 text-muted-foreground tabular-nums">
                {r.line}
              </td>
              {[r.nameEn, r.nameAr, r.town, r.categories].map((value, i) => (
                <td key={i} className="p-3">
                  <bdi>{value || "–"}</bdi>
                </td>
              ))}
              <td className="p-3">
                <bdi dir="ltr">
                  {r.phone ? `+${r.phone}` : r.phoneText || "–"}
                </bdi>
              </td>
              <td className="p-3 font-medium">
                {r.errors.length === 0 ? (
                  <span className="inline-flex items-center gap-1 text-success">
                    <Check className="size-4" aria-hidden="true" />
                    {t("rowReady")}
                  </span>
                ) : (
                  <ul className="text-destructive">
                    {r.errors.map((e) => (
                      <li key={e}>{t(`rowErrors.${e}`)}</li>
                    ))}
                  </ul>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The new hosts, each with its pairing QR (made when it is opened). */
function Imported({ done }: { done: ImportDone }) {
  const t = useTranslations("admin.import");
  const locale = useLocale();
  return (
    <div className="flex flex-col gap-4">
      <p role="status" className="text-lg font-semibold">
        {t("added", { count: done.hosts.length })}
      </p>
      {done.skipped > 0 && (
        <p className="text-muted-foreground">
          {t("skipped", { count: done.skipped })}
        </p>
      )}
      <ul
        className="flex flex-col divide-y rounded-2xl bg-card ring-1 ring-border"
        data-testid="imported-hosts"
      >
        {done.hosts.map((h) => (
          <li
            key={h.id}
            className="flex flex-wrap items-center justify-between gap-3 p-4"
          >
            <div>
              <p className="font-semibold">{pick(h.name, locale)}</p>
              <p className="text-sm text-muted-foreground">
                {pick(h.town, locale)}
                {h.phone && (
                  <>
                    {" · "}
                    <bdi dir="ltr">+{h.phone}</bdi>
                  </>
                )}
              </p>
            </div>
            <PairDialog
              hostId={h.id}
              name={pick(h.name, locale)}
              phone={h.phone}
            />
          </li>
        ))}
      </ul>
      <Link
        href="/admin/hosts"
        className={buttonVariants({
          size: "lg",
          className: "min-h-12 self-start px-6",
        })}
      >
        {t("allHosts")}
      </Link>
    </div>
  );
}
