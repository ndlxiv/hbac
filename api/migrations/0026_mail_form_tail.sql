-- Plan AE 3.5: a watched form reads only the rows after the last one it handled.
-- last_pos is that row's number in the Sheet, last_hash a hash of its cells (never
-- the cells: they hold the answerer's email). If that row no longer matches (rows
-- deleted or edited), the whole Sheet is read as before. Adding columns rebuilds nothing.
ALTER TABLE mail_forms ADD COLUMN last_pos INTEGER;
ALTER TABLE mail_forms ADD COLUMN last_hash TEXT;
