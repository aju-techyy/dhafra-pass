import { useTranslations } from "next-intl";
import { keepOptions } from "@/lib/auth/keep-options";
import { OpenGooglePassport } from "./keep-passport";

const REASONS = ["google_taken", "cancelled", "browser", "link"] as const;

/** Explains why an email link or Google didn't work (?problem= from the callback). */
export function KeepProblem({ reason }: { reason: unknown }) {
  const t = useTranslations("keep");
  const known = REASONS.find((r) => r === reason);
  if (!known) return null;
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-2xl bg-muted p-4 font-medium"
      data-testid="keep-problem"
    >
      <p>{t(`returned.${known}`)}</p>
      {known === "google_taken" && keepOptions.google && <OpenGooglePassport />}
    </div>
  );
}
