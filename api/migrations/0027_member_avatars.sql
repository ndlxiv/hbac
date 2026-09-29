-- Plan AA: a picture per member. The R2 key (avatar/<hash>.<ext>) of their own
-- upload, NULL for none. Adding a nullable column rebuilds nothing.
ALTER TABLE members ADD COLUMN avatar_key TEXT;
