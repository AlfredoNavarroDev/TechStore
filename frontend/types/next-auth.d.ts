import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface User {
    accessToken?: string;
    refreshToken?: string;
  }

  interface Session extends DefaultSession {
    accessToken: string;
    role: string;
    error?: "RefreshAccessTokenError";
    user: DefaultSession["user"] & { id: string };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    accessToken: string;
    refreshToken: string;
    accessTokenExpires: number;
    userId: string;
    role: string;
    error?: "RefreshAccessTokenError";
  }
}
