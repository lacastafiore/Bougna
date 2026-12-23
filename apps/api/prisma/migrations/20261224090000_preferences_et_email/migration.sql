-- AlterEnum
ALTER TYPE "ObjetOtp" ADD VALUE 'CHANGEMENT_EMAIL';

-- AlterTable
ALTER TABLE "utilisateur" ADD COLUMN     "accepte_emails" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "accepte_push" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "notification" ADD COLUMN     "adresse" TEXT;
