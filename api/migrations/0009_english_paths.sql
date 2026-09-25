-- Pages were renamed to English paths (/thong-bao → /notifications, …).
-- Notification links already stored point at the old path; rewrite them so a
-- click goes straight there instead of through a redirect.
UPDATE notifications SET link = '/notifications' WHERE link = '/thong-bao';
