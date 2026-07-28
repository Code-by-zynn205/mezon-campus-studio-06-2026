/*
  Warnings:

  - The values [DELIVERED] on the enum `Order_order_status` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterTable
ALTER TABLE `order` MODIFY `order_status` ENUM('PENDING', 'SOLD_OUT', 'ESCROW', 'SHIPPING', 'COMPLETED', 'CANCELLED') NOT NULL;
