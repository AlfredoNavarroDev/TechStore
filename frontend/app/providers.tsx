"use client";

import { SessionProvider } from "next-auth/react";

// Boundary aparte porque el root layout es Server Component y SessionProvider usa contexto de React.
export function Providers({ children }: { children: React.ReactNode }) {
  return <SessionProvider>{children}</SessionProvider>;
}
