DROP INDEX "securities_ticker_uq";--> statement-breakpoint
ALTER TABLE "securities" ADD COLUMN "exchange" text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "securities_ticker_exchange_uq" ON "securities" USING btree ("ticker","exchange");