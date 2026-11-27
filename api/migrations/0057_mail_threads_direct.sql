-- Plan CL 4: the inbox on the web holds every mail sent to the inbox address, not only replies to a campaign.
-- source 'reply': a reply to a campaign recipient (signed token in the address, Plan CG 7); 'direct': mail sent
-- straight to the inbox address, one conversation per sender's address.
ALTER TABLE mail_threads ADD COLUMN source TEXT NOT NULL DEFAULT 'reply' CHECK (source IN ('reply', 'direct'));
CREATE UNIQUE INDEX idx_mail_threads_direct ON mail_threads (email) WHERE source = 'direct';
