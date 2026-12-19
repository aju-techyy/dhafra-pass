"use client";

import { Mic, RotateCcw, Square } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { MAX_VOICE_NOTE_S } from "@/lib/media/limits";

export type Recording = { blob: Blob; seconds: number };

// AAC first: it plays on every phone. The rest is what each browser can record.
const FORMATS = [
  "audio/mp4;codecs=mp4a.40.2",
  "audio/webm;codecs=opus",
  "audio/mp4",
  "audio/webm",
  "audio/ogg;codecs=opus",
];

const clock = (s: number) =>
  `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Records a voice note on this phone, with playback before it is sent. */
export function VoiceRecorder({
  value,
  onChange,
  onBusy,
  recordLabel,
}: {
  value: Recording | null;
  onChange: (recording: Recording | null) => void;
  /** True while the microphone is recording. */
  onBusy: (busy: boolean) => void;
  recordLabel: string;
}) {
  const t = useTranslations("manage.stories");
  const [state, setState] = useState<"idle" | "recording">("idle");
  const [seconds, setSeconds] = useState(0);
  const [problem, setProblem] = useState<"blocked" | "unsupported" | null>(
    null,
  );
  const [url, setUrl] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | undefined>(undefined);

  // Leaving the page: let go of the microphone.
  useEffect(
    () => () => {
      window.clearInterval(timer.current);
      recorder.current?.stream.getTracks().forEach((track) => track.stop());
    },
    [],
  );
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  async function start() {
    setProblem(null);
    if (!navigator.mediaDevices?.getUserMedia || !("MediaRecorder" in window)) {
      setProblem("unsupported");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setProblem("blocked");
      return;
    }
    const mimeType = FORMATS.find((f) => MediaRecorder.isTypeSupported(f));
    const rec = new MediaRecorder(stream, {
      mimeType,
      audioBitsPerSecond: 64_000,
    });
    const chunks: Blob[] = [];
    const startedAt = Date.now();
    const elapsed = () => Math.round((Date.now() - startedAt) / 1000);
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    rec.onstop = () => {
      window.clearInterval(timer.current);
      stream.getTracks().forEach((track) => track.stop());
      setState("idle");
      onBusy(false);
      const blob = new Blob(chunks, { type: rec.mimeType });
      if (blob.size === 0) return;
      setUrl(URL.createObjectURL(blob));
      onChange({ blob, seconds: Math.max(1, elapsed()) });
    };
    recorder.current = rec;
    rec.start();
    onChange(null);
    setUrl(null);
    setSeconds(0);
    setState("recording");
    onBusy(true);
    timer.current = window.setInterval(() => {
      setSeconds(elapsed());
      if (elapsed() >= MAX_VOICE_NOTE_S && rec.state === "recording")
        rec.stop();
    }, 250);
  }

  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl bg-paper p-5 ring-1 ring-border">
      {state === "recording" ? (
        <>
          <p
            role="timer"
            className="text-3xl font-bold tabular-nums"
            data-testid="recording-time"
          >
            {clock(seconds)}
          </p>
          <p className="text-sm text-muted-foreground">
            {t("maxLength", { time: clock(MAX_VOICE_NOTE_S) })}
          </p>
          <Button
            type="button"
            size="lg"
            className="min-h-16 w-full text-lg font-bold"
            onClick={() => recorder.current?.stop()}
          >
            <Square className="size-6! fill-current" aria-hidden="true" />
            {t("stop")}
          </Button>
        </>
      ) : value && url ? (
        <>
          <audio
            controls
            src={url}
            className="w-full"
            data-testid="recording-preview"
          >
            <track kind="captions" />
          </audio>
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="min-h-12 w-full"
            onClick={start}
          >
            <RotateCcw aria-hidden="true" />
            {t("recordAgain")}
          </Button>
        </>
      ) : (
        <Button
          type="button"
          size="lg"
          className="min-h-20 w-full text-xl font-bold"
          onClick={start}
        >
          <Mic className="size-8!" aria-hidden="true" />
          {recordLabel}
        </Button>
      )}
      {problem && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {t(problem)}
        </p>
      )}
    </div>
  );
}
