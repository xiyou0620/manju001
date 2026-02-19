-- AlterTable
ALTER TABLE "GlobalSettings" ADD COLUMN     "defaultVideoDuration" INTEGER NOT NULL DEFAULT 6,
ADD COLUMN     "defaultVideoResolution" TEXT NOT NULL DEFAULT '768P',
ADD COLUMN     "minimaxApiKey" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "minimaxBaseUrl" TEXT NOT NULL DEFAULT 'https://api.minimax.io';
