"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="es">
      <body
        style={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "1rem",
          fontFamily: "system-ui, sans-serif",
          textAlign: "center",
          padding: "1.5rem",
        }}
      >
        <h1 style={{ fontSize: "1.5rem", fontWeight: 600 }}>Algo salió mal</h1>
        <p style={{ color: "#71717a", fontSize: "0.875rem" }}>
          La aplicación tuvo un error inesperado.
        </p>
        <button
          onClick={() => reset()}
          style={{
            borderRadius: "9999px",
            padding: "0.5rem 1.25rem",
            background: "#4F46E5",
            color: "#fff",
            fontSize: "0.875rem",
            border: "none",
            cursor: "pointer",
          }}
        >
          Reintentar
        </button>
      </body>
    </html>
  );
}
