CREATE TABLE "project_members" (
	"id" uuid PRIMARY KEY,
	"project_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" text DEFAULT 'member' NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_members_role_check" CHECK ("role" in ('owner', 'admin', 'member', 'viewer'))
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY,
	"key" varchar(16) NOT NULL,
	"name" varchar(128) NOT NULL,
	"description" text,
	"status" text DEFAULT 'planning' NOT NULL,
	"visibility" text DEFAULT 'private' NOT NULL,
	"owner_id" uuid NOT NULL,
	"start_date" date,
	"end_date" date,
	"next_work_item_seq" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "projects_status_check" CHECK ("status" in ('planning', 'active', 'paused', 'completed', 'archived')),
	CONSTRAINT "projects_visibility_check" CHECK ("visibility" in ('private', 'public')),
	CONSTRAINT "projects_key_check" CHECK ("key" ~ '^[A-Z][A-Z0-9]{0,15}$'),
	CONSTRAINT "projects_next_work_item_seq_check" CHECK ("next_work_item_seq" >= 0)
);
--> statement-breakpoint
CREATE TABLE "project_modules" (
	"id" uuid PRIMARY KEY,
	"project_id" uuid NOT NULL,
	"parent_id" uuid,
	"name" varchar(64) NOT NULL,
	"description" text,
	"owner_id" uuid,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_modules_parent_check" CHECK ("parent_id" is null or "parent_id" <> "id")
);
--> statement-breakpoint
CREATE TABLE "releases" (
	"id" uuid PRIMARY KEY,
	"project_id" uuid NOT NULL,
	"name" varchar(64) NOT NULL,
	"description" text,
	"status" text DEFAULT 'unreleased' NOT NULL,
	"release_date" date,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "releases_status_check" CHECK ("status" in ('unreleased', 'released', 'archived'))
);
--> statement-breakpoint
CREATE TABLE "sprints" (
	"id" uuid PRIMARY KEY,
	"project_id" uuid NOT NULL,
	"name" varchar(64) NOT NULL,
	"goal" text,
	"status" text DEFAULT 'planned' NOT NULL,
	"start_date" date,
	"end_date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sprints_status_check" CHECK ("status" in ('planned', 'active', 'completed')),
	CONSTRAINT "sprints_date_range_check" CHECK ("start_date" is null or "end_date" is null or "start_date" <= "end_date")
);
--> statement-breakpoint
CREATE TABLE "labels" (
	"id" uuid PRIMARY KEY,
	"project_id" uuid NOT NULL,
	"name" varchar(32) NOT NULL,
	"color" varchar(16) DEFAULT '#64748b' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "work_item_labels" (
	"work_item_id" uuid,
	"label_id" uuid,
	CONSTRAINT "work_item_labels_pkey" PRIMARY KEY("work_item_id","label_id")
);
--> statement-breakpoint
CREATE TABLE "work_item_statuses" (
	"id" uuid PRIMARY KEY,
	"project_id" uuid NOT NULL,
	"name" varchar(32) NOT NULL,
	"category" text NOT NULL,
	"color" varchar(16) DEFAULT '#94a3b8' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "work_item_statuses_category_check" CHECK ("category" in ('todo', 'in_progress', 'done', 'closed'))
);
--> statement-breakpoint
CREATE TABLE "work_item_type_statuses" (
	"type_id" uuid,
	"status_id" uuid,
	"is_default" boolean DEFAULT false NOT NULL,
	CONSTRAINT "work_item_type_statuses_pkey" PRIMARY KEY("type_id","status_id")
);
--> statement-breakpoint
CREATE TABLE "work_item_types" (
	"id" uuid PRIMARY KEY,
	"project_id" uuid NOT NULL,
	"name" varchar(32) NOT NULL,
	"icon" varchar(64),
	"color" varchar(16) DEFAULT '#3b82f6' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_enabled" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "work_items" (
	"id" uuid PRIMARY KEY,
	"project_id" uuid NOT NULL,
	"key_seq" integer NOT NULL,
	"type_id" uuid NOT NULL,
	"status_id" uuid NOT NULL,
	"sprint_id" uuid,
	"release_id" uuid,
	"module_id" uuid,
	"parent_id" uuid,
	"title" varchar(255) NOT NULL,
	"description" text,
	"priority" text DEFAULT 'medium' NOT NULL,
	"assignee_id" uuid,
	"reporter_id" uuid,
	"start_date" date,
	"due_date" date,
	"estimate_hours" numeric(7,2),
	"sort_order" numeric(20,10) DEFAULT '0' NOT NULL,
	"closed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "work_items_key_seq_check" CHECK ("key_seq" > 0),
	CONSTRAINT "work_items_priority_check" CHECK ("priority" in ('urgent', 'high', 'medium', 'low')),
	CONSTRAINT "work_items_date_range_check" CHECK ("start_date" is null or "due_date" is null or "start_date" <= "due_date")
);
--> statement-breakpoint
CREATE TABLE "work_item_activities" (
	"id" uuid PRIMARY KEY,
	"work_item_id" uuid NOT NULL,
	"actor_id" uuid,
	"action" varchar(32) NOT NULL,
	"field" varchar(64),
	"from_value" text,
	"to_value" text,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "work_item_attachments" (
	"id" uuid PRIMARY KEY,
	"work_item_id" uuid NOT NULL,
	"uploader_id" uuid,
	"file_name" varchar(255) NOT NULL,
	"file_size" integer NOT NULL,
	"mime_type" varchar(128),
	"storage_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "work_item_attachments_file_size_check" CHECK ("file_size" >= 0)
);
--> statement-breakpoint
CREATE TABLE "work_item_comments" (
	"id" uuid PRIMARY KEY,
	"work_item_id" uuid NOT NULL,
	"parent_id" uuid,
	"author_id" uuid,
	"content" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "work_item_relations" (
	"id" uuid PRIMARY KEY,
	"source_id" uuid NOT NULL,
	"target_id" uuid NOT NULL,
	"type" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "work_item_relations_no_self_check" CHECK ("source_id" <> "target_id"),
	CONSTRAINT "work_item_relations_type_check" CHECK ("type" in ('relates', 'blocks', 'duplicates', 'clones'))
);
--> statement-breakpoint
CREATE TABLE "work_item_watchers" (
	"work_item_id" uuid,
	"user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "work_item_watchers_pkey" PRIMARY KEY("work_item_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "worklogs" (
	"id" uuid PRIMARY KEY,
	"work_item_id" uuid NOT NULL,
	"user_id" uuid,
	"hours" numeric(6,2) NOT NULL,
	"work_date" date NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "worklogs_hours_check" CHECK ("hours" > 0)
);
--> statement-breakpoint
ALTER TABLE "sessions" ALTER COLUMN "id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "id" DROP DEFAULT;--> statement-breakpoint
CREATE UNIQUE INDEX "project_members_project_user_key" ON "project_members" ("project_id","user_id");--> statement-breakpoint
CREATE INDEX "project_members_user_id_idx" ON "project_members" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "projects_key_key" ON "projects" ("key");--> statement-breakpoint
CREATE INDEX "projects_status_idx" ON "projects" ("status");--> statement-breakpoint
CREATE INDEX "projects_owner_id_idx" ON "projects" ("owner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "project_modules_project_root_name_key" ON "project_modules" ("project_id","name") WHERE "parent_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "project_modules_project_parent_name_key" ON "project_modules" ("project_id","parent_id","name") WHERE "parent_id" is not null;--> statement-breakpoint
CREATE INDEX "project_modules_project_id_idx" ON "project_modules" ("project_id");--> statement-breakpoint
CREATE INDEX "project_modules_parent_id_idx" ON "project_modules" ("parent_id");--> statement-breakpoint
CREATE INDEX "project_modules_owner_id_idx" ON "project_modules" ("owner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "releases_project_name_key" ON "releases" ("project_id","name");--> statement-breakpoint
CREATE INDEX "releases_project_status_idx" ON "releases" ("project_id","status");--> statement-breakpoint
CREATE INDEX "sprints_project_status_idx" ON "sprints" ("project_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "labels_project_name_key" ON "labels" ("project_id","name");--> statement-breakpoint
CREATE INDEX "labels_project_id_idx" ON "labels" ("project_id");--> statement-breakpoint
CREATE INDEX "work_item_labels_label_id_idx" ON "work_item_labels" ("label_id");--> statement-breakpoint
CREATE UNIQUE INDEX "work_item_statuses_project_name_key" ON "work_item_statuses" ("project_id","name");--> statement-breakpoint
CREATE INDEX "work_item_statuses_project_id_idx" ON "work_item_statuses" ("project_id");--> statement-breakpoint
CREATE INDEX "work_item_type_statuses_status_id_idx" ON "work_item_type_statuses" ("status_id");--> statement-breakpoint
CREATE UNIQUE INDEX "work_item_types_project_name_key" ON "work_item_types" ("project_id","name");--> statement-breakpoint
CREATE INDEX "work_item_types_project_id_idx" ON "work_item_types" ("project_id");--> statement-breakpoint
CREATE UNIQUE INDEX "work_items_project_key_seq_key" ON "work_items" ("project_id","key_seq");--> statement-breakpoint
CREATE INDEX "work_items_project_status_idx" ON "work_items" ("project_id","status_id");--> statement-breakpoint
CREATE INDEX "work_items_project_type_idx" ON "work_items" ("project_id","type_id");--> statement-breakpoint
CREATE INDEX "work_items_project_sprint_idx" ON "work_items" ("project_id","sprint_id");--> statement-breakpoint
CREATE INDEX "work_items_project_release_idx" ON "work_items" ("project_id","release_id");--> statement-breakpoint
CREATE INDEX "work_items_project_module_idx" ON "work_items" ("project_id","module_id");--> statement-breakpoint
CREATE INDEX "work_items_parent_id_idx" ON "work_items" ("parent_id");--> statement-breakpoint
CREATE INDEX "work_items_assignee_id_idx" ON "work_items" ("assignee_id");--> statement-breakpoint
CREATE INDEX "work_item_activities_work_item_created_idx" ON "work_item_activities" ("work_item_id","created_at");--> statement-breakpoint
CREATE INDEX "work_item_activities_actor_id_idx" ON "work_item_activities" ("actor_id");--> statement-breakpoint
CREATE INDEX "work_item_attachments_work_item_id_idx" ON "work_item_attachments" ("work_item_id");--> statement-breakpoint
CREATE INDEX "work_item_comments_work_item_created_idx" ON "work_item_comments" ("work_item_id","created_at");--> statement-breakpoint
CREATE INDEX "work_item_comments_parent_id_idx" ON "work_item_comments" ("parent_id");--> statement-breakpoint
CREATE UNIQUE INDEX "work_item_relations_source_target_type_key" ON "work_item_relations" ("source_id","target_id","type");--> statement-breakpoint
CREATE INDEX "work_item_relations_target_id_idx" ON "work_item_relations" ("target_id");--> statement-breakpoint
CREATE INDEX "work_item_watchers_user_id_idx" ON "work_item_watchers" ("user_id");--> statement-breakpoint
CREATE INDEX "worklogs_work_item_date_idx" ON "worklogs" ("work_item_id","work_date");--> statement-breakpoint
CREATE INDEX "worklogs_user_date_idx" ON "worklogs" ("user_id","work_date");--> statement-breakpoint
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_project_id_projects_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_owner_id_users_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "project_modules" ADD CONSTRAINT "project_modules_project_id_projects_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "project_modules" ADD CONSTRAINT "project_modules_parent_id_project_modules_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "project_modules"("id");--> statement-breakpoint
ALTER TABLE "project_modules" ADD CONSTRAINT "project_modules_owner_id_users_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "releases" ADD CONSTRAINT "releases_project_id_projects_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "sprints" ADD CONSTRAINT "sprints_project_id_projects_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "labels" ADD CONSTRAINT "labels_project_id_projects_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "work_item_labels" ADD CONSTRAINT "work_item_labels_work_item_id_work_items_id_fkey" FOREIGN KEY ("work_item_id") REFERENCES "work_items"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "work_item_labels" ADD CONSTRAINT "work_item_labels_label_id_labels_id_fkey" FOREIGN KEY ("label_id") REFERENCES "labels"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "work_item_statuses" ADD CONSTRAINT "work_item_statuses_project_id_projects_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "work_item_type_statuses" ADD CONSTRAINT "work_item_type_statuses_type_id_work_item_types_id_fkey" FOREIGN KEY ("type_id") REFERENCES "work_item_types"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "work_item_type_statuses" ADD CONSTRAINT "work_item_type_statuses_status_id_work_item_statuses_id_fkey" FOREIGN KEY ("status_id") REFERENCES "work_item_statuses"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "work_item_types" ADD CONSTRAINT "work_item_types_project_id_projects_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_project_id_projects_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_type_id_work_item_types_id_fkey" FOREIGN KEY ("type_id") REFERENCES "work_item_types"("id");--> statement-breakpoint
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_status_id_work_item_statuses_id_fkey" FOREIGN KEY ("status_id") REFERENCES "work_item_statuses"("id");--> statement-breakpoint
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_sprint_id_sprints_id_fkey" FOREIGN KEY ("sprint_id") REFERENCES "sprints"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_release_id_releases_id_fkey" FOREIGN KEY ("release_id") REFERENCES "releases"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_module_id_project_modules_id_fkey" FOREIGN KEY ("module_id") REFERENCES "project_modules"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_parent_id_work_items_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "work_items"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_assignee_id_users_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "work_items" ADD CONSTRAINT "work_items_reporter_id_users_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "work_item_activities" ADD CONSTRAINT "work_item_activities_work_item_id_work_items_id_fkey" FOREIGN KEY ("work_item_id") REFERENCES "work_items"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "work_item_activities" ADD CONSTRAINT "work_item_activities_actor_id_users_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "work_item_attachments" ADD CONSTRAINT "work_item_attachments_work_item_id_work_items_id_fkey" FOREIGN KEY ("work_item_id") REFERENCES "work_items"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "work_item_attachments" ADD CONSTRAINT "work_item_attachments_uploader_id_users_id_fkey" FOREIGN KEY ("uploader_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "work_item_comments" ADD CONSTRAINT "work_item_comments_work_item_id_work_items_id_fkey" FOREIGN KEY ("work_item_id") REFERENCES "work_items"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "work_item_comments" ADD CONSTRAINT "work_item_comments_parent_id_work_item_comments_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "work_item_comments"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "work_item_comments" ADD CONSTRAINT "work_item_comments_author_id_users_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "work_item_relations" ADD CONSTRAINT "work_item_relations_source_id_work_items_id_fkey" FOREIGN KEY ("source_id") REFERENCES "work_items"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "work_item_relations" ADD CONSTRAINT "work_item_relations_target_id_work_items_id_fkey" FOREIGN KEY ("target_id") REFERENCES "work_items"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "work_item_watchers" ADD CONSTRAINT "work_item_watchers_work_item_id_work_items_id_fkey" FOREIGN KEY ("work_item_id") REFERENCES "work_items"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "work_item_watchers" ADD CONSTRAINT "work_item_watchers_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "worklogs" ADD CONSTRAINT "worklogs_work_item_id_work_items_id_fkey" FOREIGN KEY ("work_item_id") REFERENCES "work_items"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "worklogs" ADD CONSTRAINT "worklogs_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL;