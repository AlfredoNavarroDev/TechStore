"use client";

import { Suspense, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { mergeGuestCartOnLogin } from "@/lib/merge-guest-cart-on-login";

// T065 — login por Credentials (contra POST /auth/login vía NextAuth, T064) y
// por Google (redirige a Google, T062). callbackUrl viene de dónde el visitante
// fue redirigido a /login (ej. checkout) — si no hay, cae a home.
function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });
      if (!result || result.error) {
        setError("Email o contraseña incorrectos.");
        return;
      }
      await mergeGuestCartOnLogin();
      router.push(callbackUrl);
    } catch {
      setError("No se pudo iniciar sesión, intentá de nuevo.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleGoogleSignIn() {
    setIsGoogleSubmitting(true);
    await signIn("google", { callbackUrl });
  }

  return (
    <div className="px-6 py-10">
      <Card className="mx-auto mt-16 max-w-sm">
        <CardContent className="space-y-6">
          <h1 className="text-2xl font-semibold text-foreground">Iniciar sesión</h1>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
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
              <Label htmlFor="password">Contraseña</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {error && (
              <Alert variant="destructive">
                <AlertDescription data-testid="login-error">{error}</AlertDescription>
              </Alert>
            )}

            <Button type="submit" data-testid="login-submit" disabled={isSubmitting} className="w-full">
              {isSubmitting ? "Ingresando..." : "Ingresar"}
            </Button>
          </form>

          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs text-muted-foreground">o</span>
            <div className="h-px flex-1 bg-border" />
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={handleGoogleSignIn}
            disabled={isGoogleSubmitting}
            className="w-full"
          >
            {isGoogleSubmitting ? "Redirigiendo..." : "Continuar con Google"}
          </Button>

          <p className="text-center text-sm text-muted-foreground">
            ¿No tenés cuenta?{" "}
            <Link href="/register" className="font-medium text-foreground">
              Registrate
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="px-6 py-10">
          <p className="mx-auto mt-16 max-w-sm text-sm text-muted-foreground">Cargando...</p>
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
