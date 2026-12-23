"use client";

import { Suspense, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { register } from "@/lib/api-client";
import { mergeGuestCartOnLogin } from "@/lib/merge-guest-cart-on-login";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

// T065 — registro: POST directo a /auth/register (no pasa por NextAuth, T064
// solo cubre login). Email duplicado -> 409 con mensaje ya traducido por el
// GlobalExceptionFilter del backend (research.md §15), se muestra tal cual.
// Éxito -> login automático por Credentials para que quede la sesión de
// NextAuth, igual que si hubiera iniciado sesión a mano.
function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await register({ name, email, password, phone });

      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });
      if (!result || result.error) {
        // Se registró bien pero el login automático falló (raro) — mandalo a
        // /login para que entre a mano en vez de dejarlo colgado acá.
        router.push("/login");
        return;
      }
      await mergeGuestCartOnLogin();
      router.push(callbackUrl);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo completar el registro.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="px-6 py-10">
      <Card className="mx-auto mt-16 max-w-sm">
        <CardContent className="space-y-6">
          <h1 className="text-2xl font-semibold text-foreground">Crear cuenta</h1>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-2">
              <Label htmlFor="name">Nombre</Label>
              <Input
                id="name"
                name="name"
                type="text"
                autoComplete="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone">Teléfono</Label>
              <Input
                id="phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Lo usará el repartidor para contactarte en la entrega.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Contraseña</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">Mínimo 8 caracteres.</p>
            </div>

            {error && (
              <Alert variant="destructive">
                <AlertDescription data-testid="register-error">{error}</AlertDescription>
              </Alert>
            )}

            <Button type="submit" data-testid="register-submit" disabled={isSubmitting} className="w-full">
              {isSubmitting ? "Creando cuenta..." : "Crear cuenta"}
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground">
            ¿Ya tenés cuenta?{" "}
            <Link href="/login" className="font-medium text-foreground">
              Iniciá sesión
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="px-6 py-10">
          <p className="mx-auto mt-16 max-w-sm text-sm text-muted-foreground">Cargando...</p>
        </div>
      }
    >
      <RegisterForm />
    </Suspense>
  );
}
