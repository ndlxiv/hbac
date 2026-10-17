-- Plan AZ (17/10/2026): a campaign remembers the template it started from, so its
-- changes can be saved back to that template. Only a column added: campaigns made
-- before have none, and deleting a template leaves its campaigns without one.
ALTER TABLE mail_campaigns ADD COLUMN template_id INTEGER REFERENCES mail_templates(id) ON DELETE SET NULL;
