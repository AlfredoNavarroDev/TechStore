import Link from "next/link";

// T060 — el Order se crea de forma asíncrona vía webhook Stripe
// (checkout.session.completed), que puede tardar segundos más que el
// redirect del navegador. No hay orderId disponible acá, solo el
// session_id de Stripe, y GET /orders/:id aún no existe (US3) — así que
// esta página es un "gracias, estamos confirmando tu pago", no un detalle
// de pedido. Ruta con query param en vez de /orders/[id]/confirmation.
export default async function OrderConfirmationPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const { session_id: sessionId } = await searchParams;

  return (
    <div className="mx-auto w-full max-w-2xl px-6 py-16 text-center">
      <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">
        ¡Gracias por tu compra!
      </h1>
      <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
        {sessionId
          ? "Tu pago fue recibido y estamos confirmando tu pedido. Te avisaremos por correo en cuanto esté listo."
          : "Tu pago fue recibido. Te avisaremos por correo en cuanto tu pedido esté confirmado."}
      </p>
      <Link
        href="/"
        className="mt-8 inline-block rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white dark:bg-zinc-50 dark:text-zinc-900"
      >
        Volver al catálogo
      </Link>
    </div>
  );
}
