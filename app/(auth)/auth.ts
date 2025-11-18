import { compare } from "bcrypt-ts";
import NextAuth, { type DefaultSession } from "next-auth";
import type { DefaultJWT } from "next-auth/jwt";
import Credentials from "next-auth/providers/credentials";
import { getDummyPassword } from "@/lib/constants";
import { createGuestUser, getUser } from "@/lib/db/queries";
import { authConfig } from "./auth.config";

declare module "next-auth" {
  interface Session {
    user: {
      id: number;
      role: string;
      email?: string | null;
      name?: string | null;
      image?: string | null;
    };
  }

  interface User {
    id: number;
    email?: string | null;
    role: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT extends DefaultJWT {
    id: number;
    role: string;
  }
}

export const {
  handlers: { GET, POST },
  auth,
  signIn,
  signOut,
} = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {},
      async authorize({ email, password }: any) {
        const user = await getUser(email as string);

        if (!user) {
          // 防止时序攻击：即使用户不存在也执行密码比较
          await compare(password as string, getDummyPassword());
          return null;
        }

        if (!user.password) {
          // 访客用户没有密码
          await compare(password as string, getDummyPassword());
          return null;
        }

        const passwordsMatch = await compare(password as string, user.password);

        if (!passwordsMatch) {
          return null;
        }

        return {
          id: user.id,
          email: user.email,
          role: user.role,
        };
      },
    }),
    Credentials({
      id: "guest",
      credentials: {},
      async authorize() {
        const guestUser = await createGuestUser();
        return {
          id: guestUser.id,
          email: guestUser.email,
          role: guestUser.role,
        };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id as number;
        token.role = user.role;
      }

      return token;
    },
    session({ session, token }) {
      if (session.user) {
        (session.user as any).id = token.id;
        (session.user as any).role = token.role;
      }

      return session;
    },
  },
});

