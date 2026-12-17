-- Turn on Row Level Security for every table, with NO policies.
-- Supabase automatically offers tables in the "public" schema through its Data API, using a key
-- that is public by design. With RLS on and no policies, that API can read and change nothing.
-- Our app connects as the table owner, which RLS does not restrict, so the game keeps working.
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "hint_purchases" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "submissions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "interrogation_messages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "rate_limits" ENABLE ROW LEVEL SECURITY;
