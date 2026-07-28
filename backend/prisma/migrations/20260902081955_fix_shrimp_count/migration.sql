/*
  Warnings:

  - You are about to drop the column `shirimp_count` on the `ai_analysis` table. All the data in the column will be lost.
  - The values [AI_ANALYZED] on the enum `ShrimpLot_status` will be removed. If these variants are still used in the database, this will fail.
  - Added the required column `shrimp_count` to the `ai_analysis` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE `ai_analysis` DROP COLUMN `shirimp_count`,
    ADD COLUMN `shrimp_count` INTEGER NOT NULL;

-- AlterTable
ALTER TABLE `blockchain_records` MODIFY `status` ENUM('PENDING', 'CONFIRMED', 'FAILED') NOT NULL;

-- AlterTable
ALTER TABLE `shrimplot` MODIFY `status` ENUM('DRAFT', 'shirimp_count', 'LISTED', 'LOCKED', 'SOLD', 'COMPLETED') NOT NULL;
