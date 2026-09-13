ALTER TABLE "debts" ADD COLUMN "opening_paid_minor" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "debts" ADD COLUMN "payment_tracking_start_date" date DEFAULT CURRENT_DATE NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "debt_id" uuid;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_debt_id_debts_id_fk" FOREIGN KEY ("debt_id") REFERENCES "public"."debts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transactions_debt_id_idx" ON "transactions" USING btree ("debt_id");--> statement-breakpoint
-- Preserve progress that the previous calendar-based engine already displayed.
-- Future changes are driven exclusively by linked transactions.
UPDATE "debts" SET "opening_paid_minor" = "monthly_payment_minor" *
  LEAST("months_total", GREATEST(0,
    (EXTRACT(YEAR FROM CURRENT_DATE)::int - EXTRACT(YEAR FROM "start_date")::int) * 12 +
    EXTRACT(MONTH FROM CURRENT_DATE)::int - EXTRACT(MONTH FROM "start_date")::int -
    CASE WHEN EXTRACT(DAY FROM CURRENT_DATE) < EXTRACT(DAY FROM "start_date") THEN 1 ELSE 0 END
  )), "payment_tracking_start_date" = GREATEST(CURRENT_DATE, "start_date");--> statement-breakpoint
INSERT INTO "categories" ("name", "color", "icon", "is_income")
SELECT 'Debt', '#C68A5E', 'landmark', false
WHERE NOT EXISTS (SELECT 1 FROM "categories" WHERE lower("name") = 'debt');
