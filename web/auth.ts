import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { query } from "@/lib/db";
import { recordEvent } from "@/lib/events";

// A one-click local login so the app can be developed without Google credentials.
// It can never be active on a deployed build: NODE_ENV is "production" there.
const devLogin = process.env.NODE_ENV !== "production" && process.env.AUTH_DEV_LOGIN === "1";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Google,
    ...(devLogin
      ? [
          Credentials({
            id: "dev-guest",
            name: "Local dev guest",
            credentials: {},
            authorize: async () => ({ id: "dev-guest", name: "Dev Guest", email: "guest@localhost" }),
          }),
          Credentials({
            id: "dev",
            name: "Local dev user",
            credentials: {},
            authorize: async () => ({ id: "dev-user", name: "Dev User", email: "dev@localhost" }),
          }),
        ]
      : []),
  ],
  session: { strategy: "jwt" },
  pages: { signIn: "/" },
  callbacks: {
    // On sign-in, map the identity provider's account to our own user row.
    async jwt({ token, account, user }) {
      if (account) {
        const rows = await query<{ user_id: string }>(
          `insert into app.users (provider, provider_sub, email, name)
           values ($1, $2, $3, $4)
           on conflict (provider, provider_sub)
           do update set email = excluded.email, name = excluded.name
           returning user_id`,
          [account.provider, account.providerAccountId, user?.email ?? null, user?.name ?? null],
        );
        token.uid = rows[0].user_id;
        await recordEvent(rows[0].user_id, "signed_in");
      }
      return token;
    },
    async session({ session, token }) {
      if (token.uid) session.user.id = token.uid as string;
      return session;
    },
  },
});

export const devLoginEnabled = devLogin;
