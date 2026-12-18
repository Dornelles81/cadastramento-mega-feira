-- "Pedir documento no cadastro", por evento. NULL = não definida: o cadastro
-- funciona exatamente como antes. Aditiva: coluna nula e SEM default, nenhuma
-- linha existente é reescrita.
-- AlterTable
ALTER TABLE "event_configs" ADD COLUMN "requestDocuments" BOOLEAN;
