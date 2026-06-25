/*
  Warnings:

  - The values [shirimp_count] on the enum `ShrimpLot_status` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterTable
ALTER TABLE `shrimplot` MODIFY `status` ENUM('DRAFT', 'AI_ANALYZED', 'LISTED', 'LOCKED', 'SOLD', 'COMPLETED') NOT NULL;
