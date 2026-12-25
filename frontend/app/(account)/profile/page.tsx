"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { KeyRound, LogIn, LogOut, UserPlus, UserRound } from "lucide-react";
import { getMe, type PublicUser } from "@/lib/api-client";
import { PROFILE_NAV_ITEMS, isProfileTab, type ProfileTab } from "./components/profile-nav";
import { MiPerfilTab } from "./components/mi-perfil-tab";
import { FavoritosTab } from "./components/favoritos-tab";
import { MisComprasTab } from "./components/mis-compras-tab";
import { HistorialTab } from "./components/historial-tab";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

function ProfileSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-10">
      <div className="flex flex-col gap-1">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[260px_1fr]">
        <aside className="liquid-glass flex h-fit flex-col gap-1 rounded-xl border border-border/80 bg-card/45 p-5">
          <div className="flex flex-col gap-2 border-b border-border/60 pb-4">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-4 w-36" />
          </div>
          <div className="flex flex-col gap-2 pt-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-full rounded-lg" />
            ))}
          </div>
        </aside>
        <div className="flex flex-col gap-6">
          <Skeleton className="h-10 w-80 rounded-full" />
          <div className="flex flex-col gap-3">
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}

// "Mi Perfil" (mockup Stitch v2 mi_perfil_estilo_coolbox_*): shell con
// sidebar + tabs (Mi perfil/Favoritos/Mis compras/Historial), ambos
// controlados por ?tab= para que cada sección tenga URL propia. Recorte de
// alcance explícito: sin Direcciones/Tarjetas de crédito/Autenticación
// (ver app/(account)/profile/components/profile-nav.ts).
function ProfileContent() {
  const { data: session, status: sessionStatus } = useSession();
  const searchParams = useSearchParams();
  const router = useRouter();
  const activeTab: ProfileTab = isProfileTab(searchParams.get("tab"))
    ? (searchParams.get("tab") as ProfileTab)
    : "perfil";

  const [user, setUser] = useState<PublicUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (sessionStatus !== "authenticated") {
      const timeoutId = setTimeout(() => setIsLoading(false), 0);
      return () => clearTimeout(timeoutId);
    }
    let cancelled = false;
    getMe(session.accessToken)
      .then((data) => {
        if (!cancelled) setUser(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "No se pudo cargar tu perfil.");
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionStatus, session]);

  if (sessionStatus === "loading" || isLoading) {
    return <ProfileSkeleton />;
  }

  if (sessionStatus !== "authenticated") {
    return <ProfileLoggedOut />;
  }

  const sessionExpired = loadError === "SESSION_EXPIRED";

  function setTab(tab: ProfileTab) {
    router.push(tab === "perfil" ? "/profile" : `/profile?tab=${tab}`);
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-10">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold text-foreground">Mi perfil</h1>
        <p className="text-sm text-muted-foreground">
          Administra tu cuenta, tus favoritos y tus compras en un solo lugar.
        </p>
      </div>

      {sessionExpired && (
        <Alert variant="destructive" className="mt-6">
          <AlertDescription>
            Tu sesión caducó.{" "}
            <Link href="/login?callbackUrl=%2Fprofile" className="font-medium underline">
              Vuelve a iniciar sesión
            </Link>{" "}
            para ver tu perfil.
          </AlertDescription>
        </Alert>
      )}
      {loadError && !sessionExpired && (
        <Alert variant="destructive" className="mt-6">
          <AlertDescription>{loadError}</AlertDescription>
        </Alert>
      )}

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[260px_1fr]">
        <aside className="liquid-glass flex h-fit flex-col gap-1 rounded-xl border border-border/80 bg-card/45 p-5 lg:sticky lg:top-24">
          <div className="flex flex-col gap-0.5 border-b border-border/60 pb-4">
            <span className="text-xs text-muted-foreground">Bienvenido</span>
            <span className="text-base font-semibold text-foreground">
              {user?.name ?? session.user?.name}
            </span>
            <span className="truncate text-sm text-muted-foreground">
              {user?.email ?? session.user?.email}
            </span>
          </div>
          <nav className="flex flex-col gap-1 pt-3">
            {PROFILE_NAV_ITEMS.map((item) => (
              <button
                key={item.tab}
                type="button"
                onClick={() => setTab(item.tab)}
                aria-current={activeTab === item.tab ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors",
                  activeTab === item.tab
                    ? "bg-primary text-primary-foreground"
                    : "text-foreground hover:bg-muted",
                )}
              >
                <item.icon className="h-4 w-4 shrink-0" />
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => signOut()}
              className="mt-2 flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-destructive transition-colors hover:bg-destructive/10"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              Cerrar sesión
            </button>
          </nav>
        </aside>

        <div className="flex flex-col gap-6">
          <div className="liquid-glass flex w-fit flex-wrap gap-1 rounded-full border border-border/70 bg-card/55 p-1">
            {PROFILE_NAV_ITEMS.map((item) => (
              <button
                key={item.tab}
                type="button"
                onClick={() => setTab(item.tab)}
                className={cn(
                  "liquid-pill rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
                  activeTab === item.tab
                    ? "bg-primary text-primary-foreground"
                    : "text-foreground hover:bg-muted",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          {activeTab === "perfil" && user && (
            <MiPerfilTab accessToken={session.accessToken} user={user} onUserUpdated={setUser} />
          )}
          {activeTab === "favoritos" && <FavoritosTab />}
          {activeTab === "compras" && <MisComprasTab accessToken={session.accessToken} />}
          {activeTab === "historial" && <HistorialTab accessToken={session.accessToken} />}
        </div>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <ProfileContent />
    </Suspense>
  );
}

// Visitante sin sesión — mismo patrón que OrdersLoggedOut en
// (account)/orders/page.tsx, versión reducida para esta página.
function ProfileLoggedOut() {
  const callbackUrl = "/profile";

  return (
    <div className="mx-auto w-full max-w-xl px-6 py-10">
      <div className="liquid-glass animate-hero flex flex-col items-center gap-5 rounded-2xl border border-border/80 bg-card/45 p-8 text-center">
        <span className="inline-flex h-16 w-16 items-center justify-center rounded-2xl border border-primary/20 bg-primary-container text-on-primary-container">
          <UserRound className="h-8 w-8" />
        </span>
        <div className="flex flex-col gap-2">
          <h1 className="text-xl font-semibold text-foreground">
            Inicia sesión para ver tu perfil.
          </h1>
          <p className="text-sm text-muted-foreground">
            Accede a tu cuenta para actualizar tus datos, ver tus favoritos y tu historial de
            compras.
          </p>
        </div>
        <div className="flex w-full max-w-sm flex-col gap-3 sm:flex-row">
          <Button asChild className="liquid-pill flex-1 rounded-full">
            <Link href={`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`}>
              <LogIn className="h-4 w-4" />
              Iniciar sesión
            </Link>
          </Button>
          <Button asChild variant="outline" className="flex-1 rounded-full">
            <Link href="/register">
              <UserPlus className="h-4 w-4" />
              Crear cuenta
            </Link>
          </Button>
        </div>
        <span className="inline-flex items-center gap-1.5 border-t border-border/50 pt-4 text-xs text-muted-foreground">
          <KeyRound className="h-3.5 w-3.5" />
          Tus datos están protegidos
        </span>
      </div>
    </div>
  );
}
