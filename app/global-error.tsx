"use client";

// Last-resort boundary when the root layout itself fails. Translations are not
// available here, so it shows both languages side by side.
export default function GlobalError({ retry }: { retry: () => void }) {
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
        <p>
          Try again. If it keeps happening, close the page and open it again.
        </p>
        <p lang="ar" dir="rtl">
          حدث خطأ ما. حاول مرة أخرى. إذا تكرر الخطأ، أغلق الصفحة وافتحها من
          جديد.
        </p>
        <button
          type="button"
          onClick={() => retry()}
          style={{ minHeight: 44, padding: "0 1.25rem", marginTop: "1rem" }}
        >
          Try again · حاول مرة أخرى
        </button>
      </body>
    </html>
  );
}
