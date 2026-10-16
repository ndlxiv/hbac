-- Plan AY (16/10/2026): a mail's body may be written in free HTML, the whole mail as
-- the reader sees it, instead of Markdown set in the club's frame. Everything written
-- before keeps 'markdown' and is sent as it always was; the mail screen starts new
-- templates, campaigns and form confirmations in 'html'.
ALTER TABLE mail_templates ADD COLUMN format TEXT NOT NULL DEFAULT 'markdown' CHECK (format IN ('markdown', 'html'));
ALTER TABLE mail_campaigns ADD COLUMN format TEXT NOT NULL DEFAULT 'markdown' CHECK (format IN ('markdown', 'html'));
ALTER TABLE mail_forms ADD COLUMN confirm_format TEXT NOT NULL DEFAULT 'markdown' CHECK (confirm_format IN ('markdown', 'html'));
