import { PrismaClient } from "@prisma/client";

const g = globalThis as unknown as { __fathomPrisma?: PrismaClient };
export const prisma = g.__fathomPrisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") g.__fathomPrisma = prisma;
