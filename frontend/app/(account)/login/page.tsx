"use client";

import { Suspense, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { Eye, EyeOff } from "lucide-react";
import { AuthShell } from "@/components/auth-shell";
import { AuthCard } from "@/components/auth-card";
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
  const [showPassword, setShowPassword] = useState(false);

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
    <AuthCard
      ariaLabel="Iniciar sesión"
      title="Bienvenido de nuevo"
      description="Inicia sesión para seguir tus pedidos y comprar más rápido."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-foreground">Correo electrónico</span>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="tu@correo.pe"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-border bg-card/85 px-4 py-2.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="password" className="text-sm font-medium text-foreground">
              Contraseña
            </label>
            <Link href="/reset-password" className="text-sm font-medium text-primary hover:underline">
              ¿Olvidaste tu contraseña?
            </Link>
          </div>
          <div className="relative">
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-border bg-card/85 py-2.5 pl-4 pr-11 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <button
              type="button"
              aria-label="Mostrar u ocultar contraseña"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-2.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
            >
              {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
            </button>
          </div>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertDescription data-testid="login-error">{error}</AlertDescription>
          </Alert>
        )}

        <button
          type="submit"
          data-testid="login-submit"
          disabled={isSubmitting}
          className="liquid-pill w-full rounded-full bg-primary py-3 text-sm font-medium text-primary-foreground hover:opacity-95 disabled:opacity-60"
        >
          {isSubmitting ? "Ingresando..." : "Iniciar sesión"}
        </button>
      </form>

      <div className="flex items-center gap-3">
        <span className="h-px flex-1 bg-border/60" />
        <span className="text-sm text-muted-foreground">o continúa con</span>
        <span className="h-px flex-1 bg-border/60" />
      </div>

      <button
        type="button"
        onClick={handleGoogleSignIn}
        disabled={isGoogleSubmitting}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-card/75 px-4 py-2.5 text-sm font-medium text-foreground hover:border-primary disabled:opacity-60"
      >
        <span className="text-sm font-semibold text-primary">G</span>
        <span>{isGoogleSubmitting ? "Redirigiendo..." : "Continuar con Google"}</span>
      </button>

      <p className="text-center text-sm text-muted-foreground">
        ¿No tienes cuenta?{" "}
        <Link href="/register" className="font-medium text-primary hover:underline">
          Crear cuenta
        </Link>
      </p>
    </AuthCard>
  );
}

export default function LoginPage() {
  return (
    <AuthShell>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
