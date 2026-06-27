/*
  Warnings:

  - You are about to drop the column `shirimp_type` on the `shrimplot` table. All the data in the column will be lost.
  - Added the required column `shrimp_type` to the `ShrimpLot` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE `shrimplot` DROP COLUMN `shirimp_type`,
    ADD COLUMN `shrimp_type` VARCHAR(191) NOT NULL;
