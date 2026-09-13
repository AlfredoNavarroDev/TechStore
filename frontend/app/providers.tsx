"use client";

import { SessionProvider } from "next-auth/react";
import { ThemeProvider } from "next-themes";
import { CartCountProvider } from "@/lib/cart-count-context";

// Boundary aparte porque el root layout es Server Component y SessionProvider/ThemeProvider usan contexto de React.
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
        <CartCountProvider>{children}</CartCountProvider>
      </ThemeProvider>
    </SessionProvider>
  );
}
