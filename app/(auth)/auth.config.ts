import type { NextAuthConfig } from "next-auth";
import { shouldUseSecureCookies } from "@/lib/constants";

export const authConfig = {
  pages: {
    signIn: "/login",
    newUser: "/editor",
  },
  providers: [
    // added later in auth.ts since it requires bcrypt which is only compatible with Node.js
    // while this file is also used in non-Node.js environments
  ],
  callbacks: {},
  useSecureCookies: shouldUseSecureCookies(),
} satisfies NextAuthConfig;

