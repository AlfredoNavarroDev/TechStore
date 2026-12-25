"use client";

import { Suspense, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { Eye, EyeOff } from "lucide-react";
import { register } from "@/lib/api-client";
import { mergeGuestCartOnLogin } from "@/lib/merge-guest-cart-on-login";
import { AuthShell } from "@/components/auth-shell";
import { AuthCard } from "@/components/auth-card";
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
  const [showPassword, setShowPassword] = useState(false);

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
    <AuthCard
      ariaLabel="Crear cuenta"
      title="Crea tu cuenta"
      description="Compra tecnología con envío express en Lima Metropolitana."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-foreground">Nombre completo</span>
          <input
            id="name"
            name="name"
            type="text"
            autoComplete="name"
            placeholder="Tu nombre y apellido"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-border bg-card/85 px-4 py-2.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-foreground">Correo electrónico</span>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-border bg-card/85 px-3 py-2.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-foreground">Teléfono</span>
            <input
              id="phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-border bg-card/85 px-3 py-2.5 text-sm text-foreground outline-none tabular-nums focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
        </div>
        <p className="-mt-2 text-xs text-muted-foreground">Lo usará el repartidor para contactarte en la entrega.</p>

        <div className="flex flex-col gap-1">
          <label htmlFor="password" className="text-sm font-medium text-foreground">
            Contraseña
          </label>
          <div className="relative">
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              minLength={8}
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
          <span className="text-xs text-muted-foreground">Mínimo 8 caracteres.</span>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertDescription data-testid="register-error">{error}</AlertDescription>
          </Alert>
        )}

        <button
          type="submit"
          data-testid="register-submit"
          disabled={isSubmitting}
          className="liquid-pill mt-1 w-full rounded-full bg-primary py-3 text-sm font-medium text-primary-foreground hover:opacity-95 disabled:opacity-60"
        >
          {isSubmitting ? "Creando cuenta..." : "Crear cuenta"}
        </button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        ¿Ya tienes cuenta?{" "}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Iniciar sesión
        </Link>
      </p>
    </AuthCard>
  );
}

export default function RegisterPage() {
  return (
    <AuthShell>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
        <RegisterForm />
      </Suspense>
    </AuthShell>
  );
}
