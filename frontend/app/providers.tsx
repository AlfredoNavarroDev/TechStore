"use client";

import { SessionProvider } from "next-auth/react";
import { ThemeProvider } from "next-themes";
import { CartCountProvider } from "@/lib/cart-count-context";
import { WishlistProvider } from "@/lib/wishlist-context";

// Boundary aparte porque el root layout es Server Component y SessionProvider/ThemeProvider usan contexto de React.
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
        <CartCountProvider>
          <WishlistProvider>{children}</WishlistProvider>
        </CartCountProvider>
      </ThemeProvider>
    </SessionProvider>
  );
}
