// Fondo "Aurora UI" para /orders y /orders/[id] — sin esto, .liquid-glass
// (backdrop-filter) no tiene nada detrás que difuminar y las tarjetas se ven
// planas/blancas (bug reportado). Mismo patrón que (shop)/layout.tsx.
export default function OrdersLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="aurora-orb-1 absolute -top-32 -left-24 h-[680px] w-[680px] rounded-full opacity-60 blur-3xl" />
        <div className="aurora-orb-2 absolute top-1/4 -right-32 h-[620px] w-[620px] rounded-full opacity-60 blur-3xl" />
        <div className="aurora-orb-3 absolute -bottom-32 left-1/3 h-[640px] w-[640px] rounded-full opacity-60 blur-3xl" />
      </div>
      <div className="relative z-10">{children}</div>
    </div>
  );
}
