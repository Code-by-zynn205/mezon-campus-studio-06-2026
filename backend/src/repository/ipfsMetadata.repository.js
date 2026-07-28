// ipfsMetadata.repository.js

import prisma from "../lib/prisma.js";

async function create(data) {
  return await prisma.ipfs_metadata.create({
    data,
  });
}

export default {
  create,
};
