"use client";

import { Suspense, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { forgotPassword, resetPassword } from "@/lib/api-client";
import { AuthShell } from "@/components/auth-shell";
import { AuthCard } from "@/components/auth-card";
import { Alert, AlertDescription } from "@/components/ui/alert";

// Página detrás del link de /auth/forgot-password (feature Resend). Dos modos:
// - Con ?token= (vino del correo): formulario para fijar la nueva contraseña.
// - Sin token (alguien llegó acá a mano, o el link expiró): pedir el correo de
//   nuevo. El backend es enumeration-safe (siempre 200), así que el mensaje de
//   éxito acá tampoco confirma si el correo existe.
// Sin mockup Stitch propio (el export "stitch_reset_password" vino duplicado
// con el de "Mi Perfil") — usa el mismo AuthShell/AuthCard que login/registro
// para quedar consistente con el resto del sistema de diseño.
function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const [mode, setMode] = useState<"reset" | "request">(token ? "reset" : "request");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  const [email, setEmail] = useState("");
  const [requestSent, setRequestSent] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [isRequesting, setIsRequesting] = useState(false);

  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  async function handleReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResetError(null);
    if (newPassword !== confirmPassword) {
      setResetError("Las contraseñas no coinciden.");
      return;
    }
    if (!token) {
      setResetError("Falta el enlace de recuperación. Solicitá uno nuevo.");
      return;
    }
    setIsResetting(true);
    try {
      await resetPassword(token, newPassword);
      setResetSuccess(true);
      setTimeout(() => router.push("/login"), 2000);
    } catch (err) {
      setResetError(
        err instanceof Error ? err.message : "El enlace es inválido o expiró.",
      );
    } finally {
      setIsResetting(false);
    }
  }

  async function handleRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRequestError(null);
    setIsRequesting(true);
    try {
      await forgotPassword(email);
      setRequestSent(true);
    } catch (err) {
      setRequestError(
        err instanceof Error ? err.message : "No se pudo procesar la solicitud.",
      );
    } finally {
      setIsRequesting(false);
    }
  }

  return (
    <AuthCard
      ariaLabel={mode === "reset" ? "Restablecer contraseña" : "Recuperar contraseña"}
      title={mode === "reset" ? "Restablecer contraseña" : "Recuperar contraseña"}
      description={
        mode === "reset"
          ? "Elegí una nueva contraseña para tu cuenta."
          : "Te enviamos un enlace para recuperar el acceso a tu cuenta."
      }
    >
      {mode === "reset" ? (
        <form onSubmit={handleReset} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-password" className="text-sm font-medium text-foreground">
              Nueva contraseña
            </label>
            <div className="relative">
              <input
                id="new-password"
                name="new-password"
                type={showNewPassword ? "text" : "password"}
                autoComplete="new-password"
                minLength={8}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border border-border bg-card/85 py-2.5 pl-4 pr-11 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <button
                type="button"
                aria-label="Mostrar u ocultar contraseña"
                onClick={() => setShowNewPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
              >
                {showNewPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
              </button>
            </div>
            <span className="text-xs text-muted-foreground">Mínimo 8 caracteres.</span>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="confirm-password" className="text-sm font-medium text-foreground">
              Confirmar contraseña
            </label>
            <div className="relative">
              <input
                id="confirm-password"
                name="confirm-password"
                type={showConfirmPassword ? "text" : "password"}
                autoComplete="new-password"
                minLength={8}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-xl border border-border bg-card/85 py-2.5 pl-4 pr-11 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <button
                type="button"
                aria-label="Mostrar u ocultar contraseña"
                onClick={() => setShowConfirmPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
              >
                {showConfirmPassword ? (
                  <EyeOff className="h-[18px] w-[18px]" />
                ) : (
                  <Eye className="h-[18px] w-[18px]" />
                )}
              </button>
            </div>
          </div>

          {resetError && (
            <Alert variant="destructive">
              <AlertDescription data-testid="reset-error">{resetError}</AlertDescription>
            </Alert>
          )}

          {resetSuccess && (
            <Alert>
              <AlertDescription data-testid="reset-success">
                Contraseña actualizada. Redirigiendo a iniciar sesión...
              </AlertDescription>
            </Alert>
          )}

          <button
            type="submit"
            data-testid="reset-submit"
            disabled={isResetting || resetSuccess}
            className="liquid-pill w-full rounded-full bg-primary py-3 text-sm font-medium text-primary-foreground hover:opacity-95 disabled:opacity-60"
          >
            {isResetting ? "Actualizando..." : "Actualizar contraseña"}
          </button>

          <button
            type="button"
            onClick={() => setMode("request")}
            className="w-full text-center text-sm font-medium text-primary hover:underline"
          >
            ¿El enlace expiró? Solicitar uno nuevo
          </button>
        </form>
      ) : (
        <form onSubmit={handleRequest} className="flex flex-col gap-4" noValidate>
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

          {requestError && (
            <Alert variant="destructive">
              <AlertDescription data-testid="request-error">{requestError}</AlertDescription>
            </Alert>
          )}

          {requestSent && (
            <Alert>
              <AlertDescription data-testid="request-sent">
                Si el correo está registrado, te enviamos un enlace de recuperación.
              </AlertDescription>
            </Alert>
          )}

          <button
            type="submit"
            data-testid="request-submit"
            disabled={isRequesting || requestSent}
            className="liquid-pill w-full rounded-full bg-primary py-3 text-sm font-medium text-primary-foreground hover:opacity-95 disabled:opacity-60"
          >
            {isRequesting ? "Enviando..." : "Enviar enlace de recuperación"}
          </button>

          {token && (
            <button
              type="button"
              onClick={() => setMode("reset")}
              className="w-full text-center text-sm font-medium text-primary hover:underline"
            >
              Ya tengo mi enlace, restablecer ahora
            </button>
          )}
        </form>
      )}

      <p className="text-center text-sm text-muted-foreground">
        ¿Recordaste tu contraseña?{" "}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Iniciar sesión
        </Link>
      </p>
    </AuthCard>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
