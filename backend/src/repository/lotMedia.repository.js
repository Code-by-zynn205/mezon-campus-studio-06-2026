import prisma from "../lib/prisma.js";

async function createMany(lotMediaData) {
  return await prisma.lot_media.createMany({
    data: lotMediaData,
  });
}

export default {
  createMany,
};
