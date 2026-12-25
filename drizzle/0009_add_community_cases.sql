CREATE TABLE "community_case_solutions" (
	"case_id" uuid PRIMARY KEY NOT NULL,
	"solution" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "community_case_solutions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "community_cases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"author_id" uuid NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"content" jsonb NOT NULL,
	"review_note" text,
	"reviewed_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"submitted_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	CONSTRAINT "community_cases_status_check" CHECK ("community_cases"."status" in ('draft', 'pending', 'published', 'rejected', 'removed'))
);
--> statement-breakpoint
ALTER TABLE "community_cases" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "community_case_solutions" ADD CONSTRAINT "community_case_solutions_case_id_community_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."community_cases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_cases" ADD CONSTRAINT "community_cases_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_cases" ADD CONSTRAINT "community_cases_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "community_cases_author_idx" ON "community_cases" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "community_cases_status_idx" ON "community_cases" USING btree ("status","published_at");