import { createSerwistRoute } from "@serwist/turbopack";

// Builds app/sw.ts and serves it at /serwist/sw.js (static, made at build time).
// Nothing is precached: pages and their files are kept as they are used, so a
// visit on weak signal downloads nothing extra up front.
export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } =
  createSerwistRoute({
    swSrc: "app/sw.ts",
    globPatterns: [],
    useNativeEsbuild: true,
  });
