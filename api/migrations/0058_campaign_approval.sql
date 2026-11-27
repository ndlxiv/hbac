-- Plan CL 5: a campaign written by someone who cannot approve waits for a holder of mail.approve before it goes.
-- Its own columns, not a new status: the status check would need the table rebuilt, and a campaign waiting is still
-- a draft (locked while it waits). NULL: never asked; 'requested'; 'approved'; 'rejected' (with why).
ALTER TABLE mail_campaigns ADD COLUMN approval_state TEXT CHECK (approval_state IN ('requested', 'approved', 'rejected'));
ALTER TABLE mail_campaigns ADD COLUMN approval_note TEXT NOT NULL DEFAULT '';
ALTER TABLE mail_campaigns ADD COLUMN approval_requested_by INTEGER REFERENCES members (id) ON DELETE SET NULL;
ALTER TABLE mail_campaigns ADD COLUMN approval_by INTEGER REFERENCES members (id) ON DELETE SET NULL;
ALTER TABLE mail_campaigns ADD COLUMN approval_at TEXT;
