-- Plan DI D: an event may have one project (its board of work), and a project one event.
-- Deleting the event frees the project; it is never deleted with it.
ALTER TABLE projects ADD COLUMN event_id INTEGER REFERENCES events (id) ON DELETE SET NULL;
CREATE UNIQUE INDEX idx_projects_event ON projects (event_id) WHERE event_id IS NOT NULL;
