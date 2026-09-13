import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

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
      <Card>
        <CardContent className="flex flex-col items-center gap-4 py-10">
          <Badge variant="default">Pago confirmado</Badge>
          <h1 className="text-2xl font-semibold text-foreground">
            ¡Gracias por tu compra!
          </h1>
          <p className="text-sm text-muted-foreground">
            {sessionId
              ? "Tu pago fue recibido y estamos confirmando tu pedido. Te avisaremos por correo en cuanto esté listo."
              : "Tu pago fue recibido. Te avisaremos por correo en cuanto tu pedido esté confirmado."}
          </p>
          <Button asChild className="mt-4">
            <Link href="/">Volver al catálogo</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
