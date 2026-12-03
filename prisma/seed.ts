/**
 * npm run db:seed — creates the database schema (if needed) and checks the
 * connection. Prompts live in data/prompts/*.json, not in the database, so
 * nothing else is computed here.
 */
import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

execSync("npx prisma db push --skip-generate", { stdio: "inherit" });
const prisma = new PrismaClient();
const [attempts, snapshots] = await Promise.all([prisma.attempt.count(), prisma.tierSnapshot.count()]);
console.log(`Database ready (${attempts} attempts, ${snapshots} tier snapshots).`);
await prisma.$disconnect();
