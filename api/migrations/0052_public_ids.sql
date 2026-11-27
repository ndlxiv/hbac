-- Stable UUIDv4 identifiers for records linked from the UI. Integer primary keys remain
-- internal so existing foreign keys, reports, and archived references keep their meaning.
ALTER TABLE members ADD COLUMN public_id TEXT;
ALTER TABLE posts ADD COLUMN public_id TEXT;
ALTER TABLE mail_campaigns ADD COLUMN public_id TEXT;
ALTER TABLE events ADD COLUMN public_id TEXT;
ALTER TABLE bills ADD COLUMN public_id TEXT;
ALTER TABLE tasks ADD COLUMN public_id TEXT;
ALTER TABLE projects ADD COLUMN public_id TEXT;

-- UUIDv4: 122 random bits, fixed version nibble (4), and RFC 9562 variant (8..b).
UPDATE members SET public_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random() % 4) + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))) WHERE public_id IS NULL;
UPDATE posts SET public_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random() % 4) + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))) WHERE public_id IS NULL;
UPDATE mail_campaigns SET public_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random() % 4) + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))) WHERE public_id IS NULL;
UPDATE events SET public_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random() % 4) + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))) WHERE public_id IS NULL;

UPDATE projects SET public_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random() % 4) + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))) WHERE public_id IS NULL;

UPDATE tasks SET public_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random() % 4) + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))) WHERE public_id IS NULL;

UPDATE bills SET public_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random() % 4) + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))) WHERE public_id IS NULL;

CREATE UNIQUE INDEX idx_members_public_id ON members (public_id);
CREATE UNIQUE INDEX idx_posts_public_id ON posts (public_id);
CREATE UNIQUE INDEX idx_mail_campaigns_public_id ON mail_campaigns (public_id);
CREATE UNIQUE INDEX idx_events_public_id ON events (public_id);
CREATE UNIQUE INDEX idx_bills_public_id ON bills (public_id);
CREATE UNIQUE INDEX idx_tasks_public_id ON tasks (public_id);
CREATE UNIQUE INDEX idx_projects_public_id ON projects (public_id);

-- The database assigns the public identifier for every insert path (web API,
-- imports, handover, and maintenance scripts), including bulk inserts.
CREATE TRIGGER set_member_public_id AFTER INSERT ON members WHEN NEW.public_id IS NULL BEGIN
  UPDATE members SET public_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random() % 4) + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))) WHERE id = NEW.id;
END;
CREATE TRIGGER set_post_public_id AFTER INSERT ON posts WHEN NEW.public_id IS NULL BEGIN
  UPDATE posts SET public_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random() % 4) + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))) WHERE id = NEW.id;
END;
CREATE TRIGGER set_campaign_public_id AFTER INSERT ON mail_campaigns WHEN NEW.public_id IS NULL BEGIN
  UPDATE mail_campaigns SET public_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random() % 4) + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))) WHERE id = NEW.id;
END;
CREATE TRIGGER set_event_public_id AFTER INSERT ON events WHEN NEW.public_id IS NULL BEGIN
  UPDATE events SET public_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random() % 4) + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))) WHERE id = NEW.id;
END;

CREATE TRIGGER set_projects_public_id AFTER INSERT ON projects WHEN NEW.public_id IS NULL BEGIN
  UPDATE projects SET public_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random() % 4) + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))) WHERE id = NEW.id;
END;

CREATE TRIGGER set_tasks_public_id AFTER INSERT ON tasks WHEN NEW.public_id IS NULL BEGIN
  UPDATE tasks SET public_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random() % 4) + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))) WHERE id = NEW.id;
END;

CREATE TRIGGER set_bills_public_id AFTER INSERT ON bills WHEN NEW.public_id IS NULL BEGIN
  UPDATE bills SET public_id = lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random() % 4) + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))) WHERE id = NEW.id;
END;
