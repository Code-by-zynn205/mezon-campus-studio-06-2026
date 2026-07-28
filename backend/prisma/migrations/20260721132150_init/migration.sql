-- CreateTable
CREATE TABLE `user` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `full_name` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `password` VARCHAR(191) NOT NULL,
    `role` ENUM('ADMIN', 'FARMER', 'BUYER') NOT NULL,
    `wallet_address` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(191) NOT NULL,
    `company` VARCHAR(191) NOT NULL,
    `country` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `user_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ShrimpLot` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `farmer_id` BIGINT NOT NULL,
    `lote_code` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `shirimp_type` VARCHAR(191) NOT NULL,
    `description` VARCHAR(191) NOT NULL,
    `quantity` DECIMAL(65, 30) NOT NULL,
    `unit` VARCHAR(191) NOT NULL,
    `price` DECIMAL(65, 30) NOT NULL,
    `currency` VARCHAR(191) NOT NULL,
    `harvest_date` DATETIME(3) NOT NULL,
    `origin` VARCHAR(191) NOT NULL,
    `status` ENUM('DRAFT', 'AI_ANALYZED', 'LISTED', 'LOCKED', 'SOLD', 'COMPLETED') NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ShrimpLot_lote_code_key`(`lote_code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `lot_media` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `lot_id` BIGINT NOT NULL,
    `media_type` ENUM('IMAGE', 'VIDEO') NOT NULL,
    `file_url` VARCHAR(191) NOT NULL,
    `thumbail_url` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_analysis` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `lot_id` BIGINT NOT NULL,
    `model_name` VARCHAR(191) NOT NULL,
    `model_version` VARCHAR(191) NOT NULL,
    `shirimp_count` INTEGER NOT NULL,
    `confidence` DECIMAL(65, 30) NOT NULL,
    `quality_grade` VARCHAR(191) NOT NULL,
    `average_size` DECIMAL(65, 30) NOT NULL,
    `processing_time` DECIMAL(65, 30) NOT NULL,
    `ai_result` JSON NOT NULL,
    `analyzed_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ai_analysis_lot_id_key`(`lot_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ipfs_metadata` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `lot_id` BIGINT NOT NULL,
    `cid` VARCHAR(191) NOT NULL,
    `metadata_uri` VARCHAR(191) NOT NULL,
    `video_cid` VARCHAR(191) NOT NULL,
    `image_cid` VARCHAR(191) NOT NULL,
    `uploaded_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ipfs_metadata_lot_id_key`(`lot_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `blockchain_records` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `lot_id` BIGINT NOT NULL,
    `network` VARCHAR(191) NOT NULL,
    `smart_contract` VARCHAR(191) NOT NULL,
    `block_number` BIGINT NOT NULL,
    `metadate_hash` VARCHAR(191) NOT NULL,
    `status` ENUM('PENDING', 'CONFIRMED') NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `blockchain_records_lot_id_key`(`lot_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Order` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `lot_id` BIGINT NOT NULL,
    `buyer_id` BIGINT NOT NULL,
    `quatity` DECIMAL(65, 30) NOT NULL,
    `total_amount` DECIMAL(65, 30) NOT NULL,
    `currency` VARCHAR(191) NOT NULL,
    `order_status` ENUM('PENDING', 'ESCROW', 'SHIPPING', 'DELIVERED', 'COMPLETED', 'CANCELLED') NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `escrow_transactions` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `order_id` BIGINT NOT NULL,
    `contract_address` VARCHAR(191) NOT NULL,
    `tx_lock` VARCHAR(191) NOT NULL,
    `escrow_amount` DECIMAL(65, 30) NOT NULL,
    `network` VARCHAR(191) NOT NULL,
    `status` ENUM('LOCKED', 'RELEASED', 'REFUNDED') NOT NULL,
    `locked_at` DATETIME(3) NOT NULL,
    `released_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `escrow_transactions_order_id_key`(`order_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `review` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `order_id` BIGINT NOT NULL,
    `buyer_id` BIGINT NOT NULL,
    `rating` INTEGER NOT NULL,
    `comment` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `review_order_id_key`(`order_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ShrimpLot` ADD CONSTRAINT `ShrimpLot_farmer_id_fkey` FOREIGN KEY (`farmer_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `lot_media` ADD CONSTRAINT `lot_media_lot_id_fkey` FOREIGN KEY (`lot_id`) REFERENCES `ShrimpLot`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_analysis` ADD CONSTRAINT `ai_analysis_lot_id_fkey` FOREIGN KEY (`lot_id`) REFERENCES `ShrimpLot`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ipfs_metadata` ADD CONSTRAINT `ipfs_metadata_lot_id_fkey` FOREIGN KEY (`lot_id`) REFERENCES `ShrimpLot`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `blockchain_records` ADD CONSTRAINT `blockchain_records_lot_id_fkey` FOREIGN KEY (`lot_id`) REFERENCES `ShrimpLot`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Order` ADD CONSTRAINT `Order_lot_id_fkey` FOREIGN KEY (`lot_id`) REFERENCES `ShrimpLot`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Order` ADD CONSTRAINT `Order_buyer_id_fkey` FOREIGN KEY (`buyer_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `escrow_transactions` ADD CONSTRAINT `escrow_transactions_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `review` ADD CONSTRAINT `review_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `Order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `review` ADD CONSTRAINT `review_buyer_id_fkey` FOREIGN KEY (`buyer_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
