"use client";

// Last-resort boundary when the root layout itself fails. Translations are not
// available here, so it shows both languages side by side.
export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          padding: "2rem",
          lineHeight: 1.5,
        }}
      >
        <h1>Something went wrong</h1>
        <p lang="ar" dir="rtl">
          حدث خطأ ما
        </p>
        <button
          type="button"
          onClick={() => reset()}
          style={{ minHeight: 44, padding: "0 1.25rem", marginTop: "1rem" }}
        >
          Try again · حاول مرة أخرى
        </button>
      </body>
    </html>
  );
}
