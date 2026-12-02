-- A task's deadline may carry a time (Vietnam time, 'HH:MM'); without one it is due on the day, as before.
ALTER TABLE tasks ADD COLUMN due_time TEXT CHECK (due_time IS NULL OR due_time GLOB '[0-2][0-9]:[0-5][0-9]');
