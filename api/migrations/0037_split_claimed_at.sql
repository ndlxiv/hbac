-- Plan BF (17/10/2026): when a member said they had transferred their share, so the
-- person confirming it sees "Báo đã chuyển 09:12 hôm nay". Vietnam time like every
-- stored instant (0021). Shares claimed before this have none and show no time.
ALTER TABLE splits ADD COLUMN claimed_at TEXT;
