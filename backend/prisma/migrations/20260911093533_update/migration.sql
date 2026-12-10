-- AlterTable
ALTER TABLE `ipfs_metadata` MODIFY `video_cid` VARCHAR(191) NULL,
    MODIFY `image_cid` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `lot_media` MODIFY `thumbail_url` VARCHAR(191) NULL;
