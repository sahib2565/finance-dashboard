CREATE TABLE "net_worth_objectives" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"scope" text NOT NULL,
	"year" integer,
	"target_minor" bigint NOT NULL,
	"currency" char(3) NOT NULL,
	"completed_at" timestamp with time zone,
	"completed_net_worth_minor" bigint,
	"version" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "objectives_target_range" CHECK ("net_worth_objectives"."target_minor" > 0 AND "net_worth_objectives"."target_minor" <= 100000000000000),
	CONSTRAINT "objectives_scope_year" CHECK (("net_worth_objectives"."scope" = 'lifetime' AND "net_worth_objectives"."year" IS NULL) OR ("net_worth_objectives"."scope" = 'yearly' AND "net_worth_objectives"."year" IS NOT NULL AND "net_worth_objectives"."year" BETWEEN 2000 AND 9999)),
	CONSTRAINT "objectives_completion_pair" CHECK (("net_worth_objectives"."completed_at" IS NULL AND "net_worth_objectives"."completed_net_worth_minor" IS NULL) OR ("net_worth_objectives"."completed_at" IS NOT NULL AND "net_worth_objectives"."completed_net_worth_minor" IS NOT NULL AND "net_worth_objectives"."completed_net_worth_minor" >= "net_worth_objectives"."target_minor"))
);
