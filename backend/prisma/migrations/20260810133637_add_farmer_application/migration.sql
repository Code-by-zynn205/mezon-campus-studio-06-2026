-- CreateTable
CREATE TABLE `FarmerApplication` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT NOT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `farm_name` VARCHAR(191) NULL,
    `farm_address` VARCHAR(191) NULL,
    `farm_description` VARCHAR(191) NULL,
    `phone` VARCHAR(191) NULL,
    `email` VARCHAR(191) NULL,
    `submitted_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `reviewed_at` DATETIME(3) NULL,
    `reviewed_by` BIGINT NULL,
    `rejection_reason` VARCHAR(191) NULL,

    UNIQUE INDEX `FarmerApplication_user_id_key`(`user_id`),
    INDEX `FarmerApplication_status_idx`(`status`),
    INDEX `FarmerApplication_submitted_at_idx`(`submitted_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `user_role_idx` ON `user`(`role`);

-- CreateIndex
CREATE INDEX `user_created_at_idx` ON `user`(`created_at`);

-- AddForeignKey
ALTER TABLE `FarmerApplication` ADD CONSTRAINT `FarmerApplication_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
