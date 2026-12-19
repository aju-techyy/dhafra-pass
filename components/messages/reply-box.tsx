"use client";

import { Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { areaClass } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { replyToEnquiry } from "@/lib/actions/host-messages";
import { sendVisitorMessage } from "@/lib/actions/visitor-network";
import { attempt } from "@/lib/attempt";
import { MAX_MESSAGE } from "@/lib/messages/rules";

export function ReplyBox({
  enquiryId,
  hostId,
}: {
  enquiryId: string;
  /** Set on a host phone. */
  hostId?: string;
}) {
  const t = useTranslations("messages");
  const router = useRouter();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, startSending] = useTransition();
  // Stays the same when the same text is sent again, so it never arrives twice.
  const requestId = useRef<string | null>(null);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) {
      setError("message");
      return;
    }
    setError(null);
    requestId.current ??= crypto.randomUUID();
    const message = { enquiryId, requestId: requestId.current, body };
    startSending(async () => {
      const result = await attempt(() =>
        hostId
          ? replyToEnquiry({ hostId, ...message })
          : sendVisitorMessage(message),
      );
      if (!result.ok) {
        setError(result.error);
        if (result.error === "closed") router.refresh();
        return;
      }
      requestId.current = null;
      setBody("");
      router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2" noValidate>
      <Label htmlFor="reply">{t("reply")}</Label>
      <textarea
        id="reply"
        dir="auto"
        maxLength={MAX_MESSAGE}
        value={body}
        onChange={(e) => {
          setBody(e.target.value);
          requestId.current = null;
        }}
        readOnly={sending}
        aria-invalid={error === "message" ? true : undefined}
        aria-describedby={error ? "reply-error" : undefined}
        className={areaClass}
      />
      {error && (
        <p
          id="reply-error"
          role="alert"
          className="text-sm font-medium text-destructive"
        >
          {t(`errors.${error}`)}
        </p>
      )}
      <Button
        type="submit"
        size="lg"
        className="min-h-12 text-base"
        disabled={sending}
      >
        <Send className="rtl:-scale-x-100" aria-hidden="true" />
        {sending ? t("sending") : t("send")}
      </Button>
    </form>
  );
}
