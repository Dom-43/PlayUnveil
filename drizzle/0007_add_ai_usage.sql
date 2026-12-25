CREATE TABLE "ai_usage" (
	"day" date NOT NULL,
	"feature" text NOT NULL,
	"model" text NOT NULL,
	"calls" integer NOT NULL,
	"input_tokens" integer NOT NULL,
	"output_tokens" integer NOT NULL,
	CONSTRAINT "ai_usage_day_feature_model_pk" PRIMARY KEY("day","feature","model")
);
--> statement-breakpoint
ALTER TABLE "ai_usage" ENABLE ROW LEVEL SECURITY;