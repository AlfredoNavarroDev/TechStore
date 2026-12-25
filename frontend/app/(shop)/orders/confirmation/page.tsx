import Link from "next/link";
import { CheckCircle2, ShieldCheck, Store, Receipt } from "lucide-react";
import { ForYouSection } from "../../components/for-you-section";

// T060 — el Order se crea de forma asíncrona vía webhook Stripe
// (checkout.session.completed), que puede tardar segundos más que el
// redirect del navegador. No hay orderId disponible acá, solo el
// session_id de Stripe, y GET /orders/:id aún no existe (US3) — así que
// esta página es un "gracias, estamos confirmando tu pago", no un detalle
// de pedido. Ruta con query param en vez de /orders/[id]/confirmation.
//
// "Recomendado para ti" se reusa tal cual acá (en vez de "relacionados" con
// los productos recién comprados, como sugería el spec original) porque esta
// página no tiene forma de saber qué se compró — solo el session_id de
// Stripe. El checkout exige login (FR-021), así que siempre hay un userId
// para personalizar, y ese historial ya incluye la compra recién confirmada
// (RecommendationsService.recordPurchase corrió en el webhook).
export default async function OrderConfirmationPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const { session_id: sessionId } = await searchParams;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-6 py-10">
      <section
        aria-labelledby="confirm-title"
        className="liquid-glass animate-hero mx-auto flex w-full max-w-2xl flex-col items-center gap-4 rounded-2xl border border-border/80 bg-card/55 p-8 text-center"
      >
        <div className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-success-container text-on-success-container">
          <CheckCircle2 className="h-9 w-9" />
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-success-container px-3 py-1 text-sm text-on-success-container">
          <ShieldCheck className="h-4 w-4" />
          Pago confirmado
        </span>

        <div className="flex flex-col gap-1">
          <h1 id="confirm-title" className="text-2xl font-semibold text-foreground">
            ¡Gracias por tu compra!
          </h1>
          <p className="max-w-lg text-sm text-muted-foreground text-pretty">
            {sessionId
              ? "Tu pago fue procesado correctamente con Stripe. Estamos confirmando tu pedido y en unos instantes aparecerá en tu historial con el seguimiento de envío."
              : "Tu pago fue recibido. Te avisaremos por correo en cuanto tu pedido esté confirmado."}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/"
            className="liquid-pill inline-flex items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:opacity-95"
          >
            <Store className="h-[18px] w-[18px]" />
            Volver al catálogo
          </Link>
          <Link
            href="/orders"
            className="inline-flex items-center justify-center gap-2 rounded-full border border-border bg-card/75 px-6 py-3 text-sm font-medium text-foreground hover:border-primary"
          >
            <Receipt className="h-[18px] w-[18px]" />
            Ver mis pedidos
          </Link>
        </div>
      </section>

      <ForYouSection />
    </div>
  );
}
