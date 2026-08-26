import NextAuth, { type NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import { decodeAccessToken } from "@/lib/jwt";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api/v1";

interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

// Convierte un par access+refresh en los campos que vive el JWT de sesión de NextAuth
// (research.md §2 — el par del backend se guarda dentro de la sesión cifrada, nunca en
// una cookie propia). accessTokenExpires sale del claim `exp` real, no de JWT_EXPIRES_IN
// hardcodeado — evita que se desincronicen si cambia la config del backend.
function tokensToJwtFields(tokens: TokenPair) {
  const decoded = decodeAccessToken(tokens.accessToken);
  return {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    accessTokenExpires: decoded.exp * 1000,
    userId: decoded.sub,
    role: decoded.role,
    error: undefined,
  };
}

async function refreshAccessToken(refreshToken: string): Promise<TokenPair> {
  const res = await fetch(`${API_URL}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });
  if (!res.ok) {
    throw new Error("No se pudo refrescar la sesión.");
  }
  return res.json() as Promise<TokenPair>;
}

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt" },
  secret: process.env.NEXTAUTH_SECRET,
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Contraseña", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        const res = await fetch(`${API_URL}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: credentials.email,
            password: credentials.password,
          }),
        });
        if (!res.ok) {
          return null;
        }

        const tokens = (await res.json()) as TokenPair;
        const decoded = decodeAccessToken(tokens.accessToken);
        return {
          id: decoded.sub,
          email: credentials.email,
          name: credentials.email,
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        };
      },
    }),
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    }),
  ],
  callbacks: {
    async jwt({ token, user, account }) {
      // Primer login por Credentials: `user` ya trae el par del backend (authorize() arriba).
      if (user?.accessToken && user.refreshToken) {
        return {
          ...token,
          ...tokensToJwtFields({
            accessToken: user.accessToken,
            refreshToken: user.refreshToken,
          }),
        };
      }

      // Primer login por Google: cambiar el id_token de Google por el par del backend
      // (research.md §2 — el provider Google llama a POST /auth/oauth/google).
      if (account?.provider === "google" && account.id_token) {
        const res = await fetch(`${API_URL}/auth/oauth/google`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken: account.id_token }),
        });
        if (!res.ok) {
          return { ...token, error: "RefreshAccessTokenError" as const };
        }
        const tokens = (await res.json()) as TokenPair;
        return { ...token, ...tokensToJwtFields(tokens) };
      }

      // Requests siguientes: nada que hacer si el access token todavía es válido
      // (con 1 min de margen antes de expirar).
      if (
        token.accessTokenExpires &&
        Date.now() < token.accessTokenExpires - 60_000
      ) {
        return token;
      }

      // Refresh silencioso, server-side — nunca expuesto a JS del navegador.
      if (!token.refreshToken) {
        return token;
      }
      try {
        const tokens = await refreshAccessToken(token.refreshToken);
        return { ...token, ...tokensToJwtFields(tokens) };
      } catch {
        return { ...token, error: "RefreshAccessTokenError" as const };
      }
    },
    async session({ session, token }) {
      session.accessToken = token.accessToken;
      session.role = token.role;
      session.error = token.error;
      if (session.user) {
        session.user.id = token.userId;
      }
      return session;
    },
  },
};

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };
