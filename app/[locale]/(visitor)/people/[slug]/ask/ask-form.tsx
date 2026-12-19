"use client";

import { Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { SubmitButton } from "@/components/forms/submit-button";
import { areaClass, selectClass } from "@/components/forms/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { sendEnquiry } from "@/lib/actions/visitor-network";
import { attempt } from "@/lib/attempt";
import { MAX_MESSAGE, MAX_PARTY } from "@/lib/messages/rules";
import { useFocusInvalid } from "@/lib/use-focus-invalid";

export function AskForm({
  kind,
  hostId,
  hostName,
  offerings,
  offeringId,
  firstDay,
  lastDay,
}: {
  kind: "question" | "booking";
  hostId: string;
  hostName: string;
  offerings: { id: string; title: string }[];
  offeringId: string;
  firstDay: string;
  lastDay: string;
}) {
  const t = useTranslations("ask");
  const tm = useTranslations("messages");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [sending, startSending] = useTransition();
  // Stays the same when an unchanged form is sent again, so it never arrives twice.
  const requestId = useRef<string | null>(null);
  const booking = kind === "booking";
  const form = useFocusInvalid(error);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const text = (name: string) => String(data.get(name) ?? "");
    requestId.current ??= crypto.randomUUID();
    const input = {
      kind,
      hostId,
      requestId: requestId.current,
      offeringId: text("offering") || null,
      message: text("message"),
      ...(booking && {
        preferredDate: text("date"),
        partySize: Number(text("party")),
      }),
    };
    setError(null);
    startSending(async () => {
      const result = await attempt(() => sendEnquiry(input));
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(t("sent", { name: hostName }));
      router.push(`/messages/${result.id}`);
    });
  }

  const invalid = (field: string) => (error === field ? true : undefined);

  return (
    <form
      ref={form}
      onSubmit={onSubmit}
      onChange={() => {
        requestId.current = null;
      }}
      className="flex flex-col gap-4"
      noValidate
    >
      {offerings.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ask-offering">
            {booking ? t("offering") : t("about")}
          </Label>
          <select
            id="ask-offering"
            name="offering"
            defaultValue={offeringId}
            aria-invalid={invalid("offering")}
            className={selectClass}
          >
            <option value="">{booking ? t("choose") : t("anything")}</option>
            {offerings.map((o) => (
              <option key={o.id} value={o.id}>
                {o.title}
              </option>
            ))}
          </select>
        </div>
      )}
      {booking && (
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ask-date">{tm("day")}</Label>
            <Input
              id="ask-date"
              name="date"
              type="date"
              min={firstDay}
              max={lastDay}
              aria-invalid={invalid("date")}
              className="h-11 text-base"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ask-party">{tm("party")}</Label>
            <Input
              id="ask-party"
              name="party"
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_PARTY}
              defaultValue={2}
              aria-invalid={invalid("party")}
              className="h-11 text-base"
            />
          </div>
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="ask-message">
          {booking ? t("note") : t("question")}
        </Label>
        <textarea
          id="ask-message"
          name="message"
          dir="auto"
          maxLength={MAX_MESSAGE}
          aria-invalid={invalid("message")}
          className={areaClass}
        />
      </div>
      {booking && (
        <p className="text-sm text-muted-foreground">
          {t("confirmNote", { name: hostName })}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {tm(`errors.${error}`)}
        </p>
      )}
      <SubmitButton size="lg" className="min-h-14 text-base" disabled={sending}>
        <Send className="rtl:-scale-x-100" aria-hidden="true" />
        {sending ? tm("sending") : tm("send")}
      </SubmitButton>
    </form>
  );
}
