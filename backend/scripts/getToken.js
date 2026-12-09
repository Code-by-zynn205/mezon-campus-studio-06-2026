import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const prisma = new PrismaClient();
const SECRET_KEY = process.env.JWT_SECRET;

async function run() {
  try {
    const user = await prisma.user.findFirst();
    if (!user) {
      console.log('No user found in database. You need to register a user first.');
      return;
    }

    const payload = {
      id: user.id.toString(),
      wallet_address: user.wallet_address,
      role: user.role
    };

    const token = jwt.sign(payload, SECRET_KEY, { expiresIn: '1d' });
    console.log('\n--- TẠO TOKEN THÀNH CÔNG ---');
    console.log('Địa chỉ ví:', user.wallet_address);
    console.log('Token của bạn là:');
    console.log(token);
    console.log('----------------------------\n');
  } catch (error) {
    console.error(error);
  } finally {
    await prisma.$disconnect();
  }
}

run();
