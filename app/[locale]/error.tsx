"use client";

import {
  ErrorScreen,
  type ErrorScreenProps,
} from "@/components/common/error-screen";

export default function LocaleError(props: ErrorScreenProps) {
  return (
    <main className="flex flex-1 flex-col">
      <ErrorScreen {...props} />
    </main>
  );
}
