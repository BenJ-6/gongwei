-- Custom SQL migration file, put your code below! --
WITH created_types AS (
  INSERT INTO "work_item_types" ("id", "project_id", "name", "icon", "color", "sort_order")
  SELECT gen_random_uuid(), "id", '文档', 'file-text', '#a855f7', 70
  FROM "projects"
  WHERE "deleted_at" IS NULL
  ON CONFLICT ("project_id", "name") DO NOTHING
  RETURNING "id", "project_id"
), ranked_statuses AS (
  SELECT created_types."id" AS type_id, statuses."id" AS status_id,
         row_number() OVER (
           PARTITION BY created_types."id"
           ORDER BY (statuses."name" <> '待处理'), (statuses."category" <> 'todo'),
                    statuses."sort_order", statuses."id"
         ) AS position
  FROM created_types
  JOIN "work_item_statuses" AS statuses ON statuses."project_id" = created_types."project_id"
)
INSERT INTO "work_item_type_statuses" ("type_id", "status_id", "is_default")
SELECT type_id, status_id, position = 1 FROM ranked_statuses;
--> statement-breakpoint
WITH replacements AS (
  SELECT types."id" AS type_id, review."status_id" AS review_id, successor.status_id AS successor_id
  FROM "work_item_types" AS types
  JOIN "work_item_type_statuses" AS review ON review."type_id" = types."id"
  JOIN "work_item_statuses" AS original ON original."id" = review."status_id" AND original."name" = '待验收'
  JOIN LATERAL (
    SELECT available."status_id"
    FROM "work_item_type_statuses" AS available
    JOIN "work_item_statuses" AS choice ON choice."id" = available."status_id"
    WHERE available."type_id" = types."id"
      AND choice."name" <> '待验收'
      AND choice."category" IN ('todo', 'in_progress')
    ORDER BY (choice."name" <> '进行中'), (choice."category" <> 'in_progress'), choice."sort_order", choice."id"
    LIMIT 1
  ) AS successor ON true
  WHERE types."name" = '需求'
), moved_items AS (
  UPDATE "work_items" AS items
  SET "status_id" = replacements.successor_id
  FROM replacements
  WHERE items."type_id" = replacements.type_id AND items."status_id" = replacements.review_id
), reset_default AS (
  UPDATE "work_item_type_statuses" AS target
  SET "is_default" = true
  FROM replacements
  JOIN "work_item_type_statuses" AS review
    ON review."type_id" = replacements.type_id AND review."status_id" = replacements.review_id
  WHERE target."type_id" = replacements.type_id
    AND target."status_id" = replacements.successor_id
    AND review."is_default"
    AND NOT EXISTS (
      SELECT 1 FROM "work_item_type_statuses" AS existing
      WHERE existing."type_id" = target."type_id" AND existing."status_id" <> review."status_id" AND existing."is_default"
    )
)
DELETE FROM "work_item_type_statuses" AS availability
USING replacements
WHERE availability."type_id" = replacements.type_id AND availability."status_id" = replacements.review_id;
