// Tarjeta "liquid glass" compartida por login/registro/reset-password —
// calco de la <section aria-label="..."> de los mockups Stitch.
export function AuthCard({
  ariaLabel,
  title,
  description,
  children,
}: {
  ariaLabel: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-label={ariaLabel}
      className="liquid-glass animate-hero flex w-full max-w-md flex-col gap-6 rounded-2xl border border-border/80 bg-card/45 p-8 dark:bg-card/40"
    >
      <div className="flex flex-col gap-1 text-center">
        <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}
