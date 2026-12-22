-- Moves material tags out of the comma-separated "materials.description"
-- column into their own tables.

-- CreateTable
CREATE TABLE "tags" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "material_tags" (
    "material_id" TEXT NOT NULL,
    "tag_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "material_tags_pkey" PRIMARY KEY ("material_id","tag_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tags_slug_key" ON "tags"("slug");

-- CreateIndex
CREATE INDEX "material_tags_tag_id_idx" ON "material_tags"("tag_id");

-- AddForeignKey
ALTER TABLE "material_tags" ADD CONSTRAINT "material_tags_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "material_tags" ADD CONSTRAINT "material_tags_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: split each description on "/", "," or ";" the same way the app
-- did, collapse whitespace, cap names at 40 characters and build the slug
-- (lowercase, no accents) that lib/tags.ts uses. Uppercase accented letters
-- are listed too, in case the database collation does not lower them.
CREATE TEMP TABLE "_description_tags" AS
SELECT
    m."id" AS "material_id",
    m."created_at",
    parts."ord" AS "ord",
    left(btrim(regexp_replace(parts."part", '\s+', ' ', 'g')), 40) AS "name"
FROM "materials" m
CROSS JOIN LATERAL regexp_split_to_table(m."description", '[/,;]+')
    WITH ORDINALITY AS parts("part", "ord")
WHERE m."description" IS NOT NULL;

DELETE FROM "_description_tags" WHERE "name" = '';

ALTER TABLE "_description_tags" ADD COLUMN "slug" TEXT;
UPDATE "_description_tags"
SET "slug" = translate(
    lower("name"),
    'áàâãäåāăąçćčďéèêëēėęěíìîïīįñńňóòôõöōőŕřśšşťúùûüūůűųýÿźżžÁÀÂÃÄÅĀĂĄÇĆČĎÉÈÊËĒĖĘĚÍÌÎÏĪĮÑŃŇÓÒÔÕÖŌŐŔŘŚŠŞŤÚÙÛÜŪŮŰŲÝŸŹŻŽ',
    'aaaaaaaaacccdeeeeeeeeiiiiiinnnooooooorrssstuuuuuuuuyyzzzaaaaaaaaacccdeeeeeeeeiiiiiinnnooooooorrssstuuuuuuuuyyzzz'
);

-- One tag per slug, named after its oldest use.
INSERT INTO "tags" ("id", "name", "slug")
SELECT gen_random_uuid()::text, "name", "slug"
FROM (
    SELECT DISTINCT ON ("slug") "slug", "name"
    FROM "_description_tags"
    ORDER BY "slug", "created_at", "ord"
) AS first_use;

-- Link materials to tags, keeping the original order and dropping repeats.
INSERT INTO "material_tags" ("material_id", "tag_id", "position")
SELECT
    d."material_id",
    t."id",
    (row_number() OVER (PARTITION BY d."material_id" ORDER BY d."ord") - 1)::int
FROM (
    SELECT DISTINCT ON ("material_id", "slug") "material_id", "slug", "ord"
    FROM "_description_tags"
    ORDER BY "material_id", "slug", "ord"
) AS d
JOIN "tags" t ON t."slug" = d."slug";

DROP TABLE "_description_tags";

-- AlterTable
ALTER TABLE "materials" DROP COLUMN "description";
