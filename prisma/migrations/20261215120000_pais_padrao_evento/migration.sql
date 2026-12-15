-- País padrão do evento (ISO-3166 alpha-2). NULL = Brasil, comportamento de sempre.
-- Aditiva: coluna nula e SEM default, nenhuma linha existente é reescrita.
-- AlterTable
ALTER TABLE "event_configs" ADD COLUMN "defaultCountry" TEXT;
