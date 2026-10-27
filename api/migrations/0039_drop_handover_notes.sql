-- Plan BM: the handover notes feature is gone (decided 27/10/2026), table included.
-- Nothing else points at it (no foreign key, no view); the notes cannot be restored
-- except from a backup or D1 Time Travel.
DROP TABLE IF EXISTS handover_notes;
