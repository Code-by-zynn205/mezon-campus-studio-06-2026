// src/config/database.js
// Prisma Client singleton — tránh tạo nhiều connection trong dev (hot reload)
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
});

export default prisma;
