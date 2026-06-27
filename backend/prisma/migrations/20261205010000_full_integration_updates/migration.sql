-- AlterTable: user
ALTER TABLE `user` ADD COLUMN `is_locked` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable: ShrimpLot
ALTER TABLE `ShrimpLot`
  MODIFY `description` TEXT NOT NULL,
  ADD COLUMN `export_certification` VARCHAR(191) NULL,
  ADD COLUMN `certificate_cid` VARCHAR(191) NULL,
  ADD COLUMN `certificate_url` VARCHAR(191) NULL,
  MODIFY `status` ENUM('DRAFT', 'AI_ANALYZED', 'LISTED', 'LOCKED', 'SOLD', 'COMPLETED', 'HIDDEN') NOT NULL;

-- AlterTable: lot_media
ALTER TABLE `lot_media`
  MODIFY `media_type` ENUM('IMAGE', 'VIDEO', 'DOCUMENT', 'AUDIO', 'OTHER') NOT NULL;

-- AlterTable: ipfs_metadata
ALTER TABLE `ipfs_metadata`
  ADD COLUMN `certificate_cid` VARCHAR(191) NULL;

-- AlterTable: blockchain_records
ALTER TABLE `blockchain_records`
  ADD COLUMN `tx_hash` VARCHAR(191) NULL;

-- AlterTable: escrow_transactions
ALTER TABLE `escrow_transactions`
  ADD COLUMN `tx_release` VARCHAR(191) NULL,
  ADD COLUMN `tx_refund` VARCHAR(191) NULL,
  MODIFY `locked_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  MODIFY `released_at` DATETIME(3) NULL;

-- AlterTable: review
ALTER TABLE `review`
  MODIFY `comment` TEXT NOT NULL;
