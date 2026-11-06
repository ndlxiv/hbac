-- 0044 (Plan CA): the mail queue finishes what it starts. The 5-minute job looks for campaigns
-- left with nobody to send to, on this index rather than through every campaign ever sent.
CREATE INDEX idx_mail_campaigns_active ON mail_campaigns (status) WHERE status IN ('sending', 'paused');
