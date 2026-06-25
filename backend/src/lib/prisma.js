import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { PrismaClient } from "@prisma/client";

const __libDir = path.dirname(fileURLToPath(import.meta.url));
const __backendRoot = path.resolve(__libDir, "../..");
process.chdir(__backendRoot);
dotenv.config({ path: path.join(__backendRoot, ".env"), override: true });

const prisma = new PrismaClient({
  datasourceUrl: process.env.DATABASE_URL,
  transactionOptions: {
    maxWait: 15000,
    timeout: 30000,
  },
});

export default prisma;
