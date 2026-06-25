/*
  Warnings:

  - You are about to drop the column `quatity` on the `order` table. All the data in the column will be lost.
  - Added the required column `quantity` to the `Order` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE `order` DROP COLUMN `quatity`,
    ADD COLUMN `quantity` DECIMAL(65, 30) NOT NULL;
