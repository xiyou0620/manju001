-- AlterTable
ALTER TABLE "GlobalSettings" ADD COLUMN     "suapiApiKey" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "suapiBaseUrl" TEXT NOT NULL DEFAULT 'https://api.suapi.top';
