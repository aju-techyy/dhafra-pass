"use client";

import { useState } from "react";
import { ClaimFlow } from "@/components/stamp/claim-flow";

export function DeepLinkClaim({ payload }: { payload: string }) {
  // The scan moment is when this page opened (the code was just scanned).
  const [scannedAt] = useState(() => Date.now());
  const [source] = useState(() => ({ payload }));
  return <ClaimFlow source={source} scannedAt={scannedAt} />;
}
