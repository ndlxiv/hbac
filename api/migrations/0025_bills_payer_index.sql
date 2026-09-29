-- Plan AE 1.5: bills are looked up by who paid in seven places (payments waiting for
-- the payer, the approval digest, activity statistics). Adding an index rebuilds nothing.
CREATE INDEX idx_bills_payer ON bills (paid_by_member_id, status);
