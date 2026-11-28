-- 28/11/2026: the six templates of 0063 read badly on a phone. The club's full name at the top right pushed the mark
-- and name onto two lines, and every one was signed by a Ban, which not every mail is. Same changes as the system
-- mails: the mark and the short name only at the top, the foot names the club once, the letter ends at "Trân trọng,".
-- Only the exact pieces 0063 wrote are replaced, so a template a club has already rewritten keeps its own words.
UPDATE mail_templates SET body =
  REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(body,
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle;"><img src="https://hbac.io.vn/logo/icon-96.png" width="32" height="32" alt="HBAC" style="display:inline-block;vertical-align:middle;border:0;border-radius:6px;"><span style="display:inline-block;vertical-align:middle;margin-left:10px;font-size:16px;font-weight:700;color:#0b1f3a;">HBAC</span></td>
<td align="right" style="vertical-align:middle;font-size:12px;color:#64748b;">HUST Business Analytics Club</td>
</tr></table>',
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle;"><img src="https://hbac.io.vn/logo/icon-96.png" width="32" height="32" alt="HBAC" style="display:block;border:0;border-radius:6px;"></td>
<td style="vertical-align:middle;padding-left:10px;font-size:16px;font-weight:700;color:#0b1f3a;white-space:nowrap;">HBAC</td>
</tr></table>'),
    '<strong style="color:#334155;">HBAC, HUST Business Analytics Club</strong>', '<strong style="color:#334155;">HBAC</strong>'),
    'Trân trọng,<br><strong style="color:#0b1f3a;">Ban Sự kiện HBAC</strong>', 'Trân trọng,'),
    'Trân trọng,<br><strong style="color:#0b1f3a;">Ban Đối ngoại HBAC</strong>', 'Trân trọng,'),
    'Trân trọng,<br><strong style="color:#0b1f3a;">Ban Điều hành HBAC</strong>', 'Trân trọng,'),
  updated_at = datetime('now', '+7 hours')
WHERE name IN ('Sự kiện: Thư mời', 'Sự kiện: Xác nhận đăng ký', 'Sự kiện: Nhắc lịch', 'Sự kiện: Cảm ơn sau sự kiện', 'Đối tác: Thư ngỏ hợp tác', 'Đối tác: Cảm ơn nhà tài trợ');
