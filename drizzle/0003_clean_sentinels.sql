CREATE TABLE "assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"value_minor" bigint NOT NULL,
	"currency" char(3) DEFAULT 'EUR' NOT NULL,
	"annual_change_pct" numeric(7, 3) DEFAULT '0' NOT NULL,
	"valuation_date" date NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assets_value_range" CHECK ("assets"."value_minor" >= 0 AND "assets"."value_minor" <= 100000000000000),
	CONSTRAINT "assets_rate_range" CHECK ("assets"."annual_change_pct" >= -100 AND "assets"."annual_change_pct" <= 1000)
);
