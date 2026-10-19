import { AccountRole } from '@prisma/client';

declare module 'next-auth' {
  interface Session {
    userId: string;
    activeAccountId: string;
    accounts: { accountId: string; accountName: string; role: AccountRole }[];
    email?: string;
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    userId: string;
    email?: string;
    activeAccountId: string;
    accounts: { accountId: string; accountName: string; role: AccountRole }[];
  }
}
