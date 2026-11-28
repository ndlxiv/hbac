-- Plan CS 2 (28/11/2026): six templates in the system mails' frame, after the letters of the big firms' Management
-- Trainee programmes: four for an event (invitation, registration confirmed, reminder, thanks) and two for partners
-- (an offer to work together, thanks to a sponsor). HTML, edited like any other template; the four already there stay.
-- INSERT OR IGNORE: a club that already has a template of the same name keeps its own.
INSERT OR IGNORE INTO mail_templates (name, subject, body, format, sort_order) VALUES
  ('Sự kiện: Thư mời', '[HBAC] Thư mời tham dự {{Tên sự kiện}}', '<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{Tên sự kiện}}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f6f9;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f6f9;"><tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #e5e9f0;border-radius:8px;font-family:''Segoe UI'',''Helvetica Neue'',Helvetica,Arial,sans-serif;color:#334155;">
<tr><td style="height:4px;line-height:4px;font-size:0;background-color:#0369a1;border-radius:8px 8px 0 0;">&nbsp;</td></tr>
<tr><td style="padding:22px 40px 18px;border-bottom:1px solid #eef1f5;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle;"><img src="https://hbac.io.vn/logo/icon-96.png" width="32" height="32" alt="HBAC" style="display:inline-block;vertical-align:middle;border:0;border-radius:6px;"><span style="display:inline-block;vertical-align:middle;margin-left:10px;font-size:16px;font-weight:700;color:#0b1f3a;">HBAC</span></td>
<td align="right" style="vertical-align:middle;font-size:12px;color:#64748b;">HUST Business Analytics Club</td>
</tr></table>
</td></tr>
<tr><td style="padding:32px 40px 8px;">
<p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#0369a1;">Thư mời</p>
<h1 style="margin:0 0 20px;font-size:24px;line-height:1.3;font-weight:700;color:#0b1f3a;">{{Tên sự kiện}}</h1>
<div style="font-size:15px;line-height:1.65;">
<p style="margin:0 0 12px;">Chào {{Họ tên}},</p><p style="margin:0 0 12px;">HBAC trân trọng mời bạn tham dự <strong>{{Tên sự kiện}}</strong>. Đây là dịp để bạn gặp gỡ, trao đổi và học hỏi cùng các anh chị đi trước trong lĩnh vực phân tích kinh doanh.</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0;border:1px solid #e5e9f0;border-radius:6px;border-collapse:separate;"><tr><td style="padding:10px 16px;font-size:13px;color:#64748b;width:40%;">Thời gian</td><td style="padding:10px 16px;font-size:14px;font-weight:600;color:#0b1f3a;">{{Thời gian}}</td></tr><tr><td style="padding:10px 16px;font-size:13px;color:#64748b;width:40%;border-top:1px solid #eef1f5;">Địa điểm</td><td style="padding:10px 16px;font-size:14px;font-weight:600;color:#0b1f3a;border-top:1px solid #eef1f5;">{{Địa điểm}}</td></tr><tr><td style="padding:10px 16px;font-size:13px;color:#64748b;width:40%;border-top:1px solid #eef1f5;">Hạn đăng ký</td><td style="padding:10px 16px;font-size:14px;font-weight:600;color:#0b1f3a;border-top:1px solid #eef1f5;">{{Hạn đăng ký}}</td></tr></table><table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:28px auto;"><tr><td align="center" style="background-color:#0369a1;border-radius:6px;"><a href="{{Link}}" style="display:inline-block;padding:12px 28px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;">Đăng ký tham dự</a></td></tr></table><p style="margin:0 0 12px;font-size:13px;color:#64748b;">Số chỗ có hạn. Nếu nút không mở được, hãy chép đường dẫn sau vào trình duyệt: {{Link}}</p>
</div>
</td></tr>
<tr><td style="padding:8px 40px 32px;font-size:15px;line-height:1.65;">Trân trọng,<br><strong style="color:#0b1f3a;">Ban Sự kiện HBAC</strong></td></tr>
<tr><td style="padding:20px 40px;background-color:#f8fafc;border-top:1px solid #eef1f5;border-radius:0 0 8px 8px;font-size:12px;line-height:1.6;color:#64748b;">
<strong style="color:#334155;">HBAC, HUST Business Analytics Club</strong><br>Đại học Bách khoa Hà Nội<br><a href="https://hbac.io.vn" style="color:#0369a1;text-decoration:none;">hbac.io.vn</a>
</td></tr>
</table></td></tr></table>
</body>
</html>
', 'html', 10),
  ('Sự kiện: Xác nhận đăng ký', '[HBAC] Xác nhận đăng ký {{Tên sự kiện}}', '<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Bạn đã đăng ký thành công</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f6f9;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f6f9;"><tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #e5e9f0;border-radius:8px;font-family:''Segoe UI'',''Helvetica Neue'',Helvetica,Arial,sans-serif;color:#334155;">
<tr><td style="height:4px;line-height:4px;font-size:0;background-color:#0369a1;border-radius:8px 8px 0 0;">&nbsp;</td></tr>
<tr><td style="padding:22px 40px 18px;border-bottom:1px solid #eef1f5;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle;"><img src="https://hbac.io.vn/logo/icon-96.png" width="32" height="32" alt="HBAC" style="display:inline-block;vertical-align:middle;border:0;border-radius:6px;"><span style="display:inline-block;vertical-align:middle;margin-left:10px;font-size:16px;font-weight:700;color:#0b1f3a;">HBAC</span></td>
<td align="right" style="vertical-align:middle;font-size:12px;color:#64748b;">HUST Business Analytics Club</td>
</tr></table>
</td></tr>
<tr><td style="padding:32px 40px 8px;">
<p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#0369a1;">Xác nhận đăng ký</p>
<h1 style="margin:0 0 20px;font-size:24px;line-height:1.3;font-weight:700;color:#0b1f3a;">Bạn đã đăng ký thành công</h1>
<div style="font-size:15px;line-height:1.65;">
<p style="margin:0 0 12px;">Chào {{Họ tên}},</p><p style="margin:0 0 12px;">Cảm ơn bạn đã đăng ký tham dự <strong>{{Tên sự kiện}}</strong>. Chỗ của bạn đã được giữ.</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0;border:1px solid #e5e9f0;border-radius:6px;border-collapse:separate;"><tr><td style="padding:10px 16px;font-size:13px;color:#64748b;width:40%;">Sự kiện</td><td style="padding:10px 16px;font-size:14px;font-weight:600;color:#0b1f3a;">{{Tên sự kiện}}</td></tr><tr><td style="padding:10px 16px;font-size:13px;color:#64748b;width:40%;border-top:1px solid #eef1f5;">Thời gian</td><td style="padding:10px 16px;font-size:14px;font-weight:600;color:#0b1f3a;border-top:1px solid #eef1f5;">{{Thời gian}}</td></tr><tr><td style="padding:10px 16px;font-size:13px;color:#64748b;width:40%;border-top:1px solid #eef1f5;">Địa điểm</td><td style="padding:10px 16px;font-size:14px;font-weight:600;color:#0b1f3a;border-top:1px solid #eef1f5;">{{Địa điểm}}</td></tr></table><p style="margin:20px 0 8px;font-size:14px;font-weight:700;color:#0b1f3a;">Chuẩn bị trước buổi</p><ul style="margin:0 0 12px;padding-left:20px;"><li style="margin:0 0 6px;">Có mặt trước giờ bắt đầu 15 phút để check-in.</li><li style="margin:0 0 6px;">Mang theo thẻ sinh viên hoặc giấy tờ tuỳ thân.</li><li style="margin:0 0 6px;">Mang máy tính nếu buổi có phần thực hành.</li></ul><table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:28px auto;"><tr><td align="center" style="background-color:#0369a1;border-radius:6px;"><a href="{{Link}}" style="display:inline-block;padding:12px 28px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;">Xem chi tiết sự kiện</a></td></tr></table><p style="margin:0 0 12px;font-size:13px;color:#64748b;">Nếu không thể tham dự, hãy trả lời thư này để HBAC nhường chỗ cho bạn khác.</p>
</div>
</td></tr>
<tr><td style="padding:8px 40px 32px;font-size:15px;line-height:1.65;">Trân trọng,<br><strong style="color:#0b1f3a;">Ban Sự kiện HBAC</strong></td></tr>
<tr><td style="padding:20px 40px;background-color:#f8fafc;border-top:1px solid #eef1f5;border-radius:0 0 8px 8px;font-size:12px;line-height:1.6;color:#64748b;">
<strong style="color:#334155;">HBAC, HUST Business Analytics Club</strong><br>Đại học Bách khoa Hà Nội<br><a href="https://hbac.io.vn" style="color:#0369a1;text-decoration:none;">hbac.io.vn</a>
</td></tr>
</table></td></tr></table>
</body>
</html>
', 'html', 11),
  ('Sự kiện: Nhắc lịch', '[HBAC] Nhắc lịch: {{Tên sự kiện}} sắp diễn ra', '<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{Tên sự kiện}} sắp diễn ra</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f6f9;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f6f9;"><tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #e5e9f0;border-radius:8px;font-family:''Segoe UI'',''Helvetica Neue'',Helvetica,Arial,sans-serif;color:#334155;">
<tr><td style="height:4px;line-height:4px;font-size:0;background-color:#0369a1;border-radius:8px 8px 0 0;">&nbsp;</td></tr>
<tr><td style="padding:22px 40px 18px;border-bottom:1px solid #eef1f5;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle;"><img src="https://hbac.io.vn/logo/icon-96.png" width="32" height="32" alt="HBAC" style="display:inline-block;vertical-align:middle;border:0;border-radius:6px;"><span style="display:inline-block;vertical-align:middle;margin-left:10px;font-size:16px;font-weight:700;color:#0b1f3a;">HBAC</span></td>
<td align="right" style="vertical-align:middle;font-size:12px;color:#64748b;">HUST Business Analytics Club</td>
</tr></table>
</td></tr>
<tr><td style="padding:32px 40px 8px;">
<p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#0369a1;">Nhắc lịch</p>
<h1 style="margin:0 0 20px;font-size:24px;line-height:1.3;font-weight:700;color:#0b1f3a;">{{Tên sự kiện}} sắp diễn ra</h1>
<div style="font-size:15px;line-height:1.65;">
<p style="margin:0 0 12px;">Chào {{Họ tên}},</p><p style="margin:0 0 12px;">HBAC xin nhắc bạn lịch tham dự <strong>{{Tên sự kiện}}</strong>. Chúng tôi rất mong được gặp bạn.</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0;border:1px solid #e5e9f0;border-radius:6px;border-collapse:separate;"><tr><td style="padding:10px 16px;font-size:13px;color:#64748b;width:40%;">Thời gian</td><td style="padding:10px 16px;font-size:14px;font-weight:600;color:#0b1f3a;">{{Thời gian}}</td></tr><tr><td style="padding:10px 16px;font-size:13px;color:#64748b;width:40%;border-top:1px solid #eef1f5;">Địa điểm</td><td style="padding:10px 16px;font-size:14px;font-weight:600;color:#0b1f3a;border-top:1px solid #eef1f5;">{{Địa điểm}}</td></tr></table><table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:28px auto;"><tr><td align="center" style="background-color:#0369a1;border-radius:6px;"><a href="{{Link}}" style="display:inline-block;padding:12px 28px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;">Xem đường đi và chi tiết</a></td></tr></table><p style="margin:0 0 12px;font-size:13px;color:#64748b;">Nếu kế hoạch của bạn thay đổi, hãy báo lại để HBAC sắp xếp chỗ ngồi phù hợp.</p>
</div>
</td></tr>
<tr><td style="padding:8px 40px 32px;font-size:15px;line-height:1.65;">Trân trọng,<br><strong style="color:#0b1f3a;">Ban Sự kiện HBAC</strong></td></tr>
<tr><td style="padding:20px 40px;background-color:#f8fafc;border-top:1px solid #eef1f5;border-radius:0 0 8px 8px;font-size:12px;line-height:1.6;color:#64748b;">
<strong style="color:#334155;">HBAC, HUST Business Analytics Club</strong><br>Đại học Bách khoa Hà Nội<br><a href="https://hbac.io.vn" style="color:#0369a1;text-decoration:none;">hbac.io.vn</a>
</td></tr>
</table></td></tr></table>
</body>
</html>
', 'html', 12),
  ('Sự kiện: Cảm ơn sau sự kiện', '[HBAC] Cảm ơn bạn đã tham dự {{Tên sự kiện}}', '<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cảm ơn bạn đã đồng hành</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f6f9;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f6f9;"><tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #e5e9f0;border-radius:8px;font-family:''Segoe UI'',''Helvetica Neue'',Helvetica,Arial,sans-serif;color:#334155;">
<tr><td style="height:4px;line-height:4px;font-size:0;background-color:#0369a1;border-radius:8px 8px 0 0;">&nbsp;</td></tr>
<tr><td style="padding:22px 40px 18px;border-bottom:1px solid #eef1f5;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle;"><img src="https://hbac.io.vn/logo/icon-96.png" width="32" height="32" alt="HBAC" style="display:inline-block;vertical-align:middle;border:0;border-radius:6px;"><span style="display:inline-block;vertical-align:middle;margin-left:10px;font-size:16px;font-weight:700;color:#0b1f3a;">HBAC</span></td>
<td align="right" style="vertical-align:middle;font-size:12px;color:#64748b;">HUST Business Analytics Club</td>
</tr></table>
</td></tr>
<tr><td style="padding:32px 40px 8px;">
<p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#0369a1;">Cảm ơn</p>
<h1 style="margin:0 0 20px;font-size:24px;line-height:1.3;font-weight:700;color:#0b1f3a;">Cảm ơn bạn đã đồng hành</h1>
<div style="font-size:15px;line-height:1.65;">
<p style="margin:0 0 12px;">Chào {{Họ tên}},</p><p style="margin:0 0 12px;">Cảm ơn bạn đã dành thời gian tham dự <strong>{{Tên sự kiện}}</strong>. Sự có mặt và những câu hỏi của bạn đã làm buổi chia sẻ thêm ý nghĩa.</p><p style="margin:0 0 12px;">Tài liệu, hình ảnh của buổi và một khảo sát ngắn (khoảng 2 phút) đã sẵn sàng. Góp ý của bạn giúp HBAC làm những chương trình sau tốt hơn.</p><table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:28px auto;"><tr><td align="center" style="background-color:#0369a1;border-radius:6px;"><a href="{{Link}}" style="display:inline-block;padding:12px 28px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;">Xem tài liệu và góp ý</a></td></tr></table><p style="margin:0 0 12px;font-size:13px;color:#64748b;">Theo dõi hbac.io.vn để không bỏ lỡ các hoạt động tiếp theo của CLB.</p>
</div>
</td></tr>
<tr><td style="padding:8px 40px 32px;font-size:15px;line-height:1.65;">Trân trọng,<br><strong style="color:#0b1f3a;">Ban Sự kiện HBAC</strong></td></tr>
<tr><td style="padding:20px 40px;background-color:#f8fafc;border-top:1px solid #eef1f5;border-radius:0 0 8px 8px;font-size:12px;line-height:1.6;color:#64748b;">
<strong style="color:#334155;">HBAC, HUST Business Analytics Club</strong><br>Đại học Bách khoa Hà Nội<br><a href="https://hbac.io.vn" style="color:#0369a1;text-decoration:none;">hbac.io.vn</a>
</td></tr>
</table></td></tr></table>
</body>
</html>
', 'html', 13),
  ('Đối tác: Thư ngỏ hợp tác', '[HBAC] Thư ngỏ hợp tác cùng {{Tên sự kiện}}', '<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Đồng hành cùng HBAC tại {{Tên sự kiện}}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f6f9;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f6f9;"><tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #e5e9f0;border-radius:8px;font-family:''Segoe UI'',''Helvetica Neue'',Helvetica,Arial,sans-serif;color:#334155;">
<tr><td style="height:4px;line-height:4px;font-size:0;background-color:#0369a1;border-radius:8px 8px 0 0;">&nbsp;</td></tr>
<tr><td style="padding:22px 40px 18px;border-bottom:1px solid #eef1f5;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle;"><img src="https://hbac.io.vn/logo/icon-96.png" width="32" height="32" alt="HBAC" style="display:inline-block;vertical-align:middle;border:0;border-radius:6px;"><span style="display:inline-block;vertical-align:middle;margin-left:10px;font-size:16px;font-weight:700;color:#0b1f3a;">HBAC</span></td>
<td align="right" style="vertical-align:middle;font-size:12px;color:#64748b;">HUST Business Analytics Club</td>
</tr></table>
</td></tr>
<tr><td style="padding:32px 40px 8px;">
<p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#0369a1;">Thư ngỏ hợp tác</p>
<h1 style="margin:0 0 20px;font-size:24px;line-height:1.3;font-weight:700;color:#0b1f3a;">Đồng hành cùng HBAC tại {{Tên sự kiện}}</h1>
<div style="font-size:15px;line-height:1.65;">
<p style="margin:0 0 12px;">Kính gửi {{Họ tên}},</p><p style="margin:0 0 12px;">Thay mặt Câu lạc bộ Phân tích Kinh doanh HBAC, Đại học Bách khoa Hà Nội, chúng tôi trân trọng gửi tới {{Đơn vị}} lời mời đồng hành cùng <strong>{{Tên sự kiện}}</strong>.</p><p style="margin:0 0 12px;">HBAC là cộng đồng sinh viên yêu thích phân tích dữ liệu và kinh doanh, với các hoạt động thường niên như workshop chuyên môn, cuộc thi HBAAC và chuỗi chia sẻ cùng doanh nghiệp.</p><p style="margin:20px 0 8px;font-size:14px;font-weight:700;color:#0b1f3a;">Quyền lợi dành cho đối tác</p><ul style="margin:0 0 12px;padding-left:20px;"><li style="margin:0 0 6px;">Hiện diện thương hiệu trên các ấn phẩm và kênh truyền thông của chương trình.</li><li style="margin:0 0 6px;">Gặp gỡ, tuyển dụng sinh viên có năng lực phân tích dữ liệu.</li><li style="margin:0 0 6px;">Chia sẻ chuyên môn trực tiếp tại sự kiện.</li></ul><table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:28px auto;"><tr><td align="center" style="background-color:#0369a1;border-radius:6px;"><a href="{{Link}}" style="display:inline-block;padding:12px 28px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;">Xem hồ sơ tài trợ</a></td></tr></table><p style="margin:0 0 12px;">Chúng tôi rất mong có dịp trao đổi thêm với {{Đơn vị}} vào thời gian thuận tiện của Quý đối tác.</p>
</div>
</td></tr>
<tr><td style="padding:8px 40px 32px;font-size:15px;line-height:1.65;">Trân trọng,<br><strong style="color:#0b1f3a;">Ban Đối ngoại HBAC</strong></td></tr>
<tr><td style="padding:20px 40px;background-color:#f8fafc;border-top:1px solid #eef1f5;border-radius:0 0 8px 8px;font-size:12px;line-height:1.6;color:#64748b;">
<strong style="color:#334155;">HBAC, HUST Business Analytics Club</strong><br>Đại học Bách khoa Hà Nội<br><a href="https://hbac.io.vn" style="color:#0369a1;text-decoration:none;">hbac.io.vn</a>
</td></tr>
</table></td></tr></table>
</body>
</html>
', 'html', 14),
  ('Đối tác: Cảm ơn nhà tài trợ', '[HBAC] Thư cảm ơn {{Đơn vị}}', '<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cảm ơn {{Đơn vị}} đã đồng hành</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f6f9;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f6f9;"><tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #e5e9f0;border-radius:8px;font-family:''Segoe UI'',''Helvetica Neue'',Helvetica,Arial,sans-serif;color:#334155;">
<tr><td style="height:4px;line-height:4px;font-size:0;background-color:#0369a1;border-radius:8px 8px 0 0;">&nbsp;</td></tr>
<tr><td style="padding:22px 40px 18px;border-bottom:1px solid #eef1f5;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle;"><img src="https://hbac.io.vn/logo/icon-96.png" width="32" height="32" alt="HBAC" style="display:inline-block;vertical-align:middle;border:0;border-radius:6px;"><span style="display:inline-block;vertical-align:middle;margin-left:10px;font-size:16px;font-weight:700;color:#0b1f3a;">HBAC</span></td>
<td align="right" style="vertical-align:middle;font-size:12px;color:#64748b;">HUST Business Analytics Club</td>
</tr></table>
</td></tr>
<tr><td style="padding:32px 40px 8px;">
<p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#0369a1;">Thư cảm ơn</p>
<h1 style="margin:0 0 20px;font-size:24px;line-height:1.3;font-weight:700;color:#0b1f3a;">Cảm ơn {{Đơn vị}} đã đồng hành</h1>
<div style="font-size:15px;line-height:1.65;">
<p style="margin:0 0 12px;">Kính gửi {{Họ tên}},</p><p style="margin:0 0 12px;">Thay mặt Ban Điều hành HBAC, chúng tôi xin gửi lời cảm ơn chân thành tới {{Đơn vị}} vì đã đồng hành cùng <strong>{{Tên sự kiện}}</strong>.</p><p style="margin:0 0 12px;">Sự hỗ trợ của Quý đối tác đã góp phần quan trọng vào thành công của chương trình. Báo cáo tổng kết với các con số, hình ảnh và phản hồi của người tham dự đã sẵn sàng.</p><table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:28px auto;"><tr><td align="center" style="background-color:#0369a1;border-radius:6px;"><a href="{{Link}}" style="display:inline-block;padding:12px 28px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;">Xem báo cáo tổng kết</a></td></tr></table><p style="margin:0 0 12px;">HBAC rất mong tiếp tục được hợp tác cùng {{Đơn vị}} trong các chương trình sắp tới.</p>
</div>
</td></tr>
<tr><td style="padding:8px 40px 32px;font-size:15px;line-height:1.65;">Trân trọng,<br><strong style="color:#0b1f3a;">Ban Đối ngoại HBAC</strong></td></tr>
<tr><td style="padding:20px 40px;background-color:#f8fafc;border-top:1px solid #eef1f5;border-radius:0 0 8px 8px;font-size:12px;line-height:1.6;color:#64748b;">
<strong style="color:#334155;">HBAC, HUST Business Analytics Club</strong><br>Đại học Bách khoa Hà Nội<br><a href="https://hbac.io.vn" style="color:#0369a1;text-decoration:none;">hbac.io.vn</a>
</td></tr>
</table></td></tr></table>
</body>
</html>
', 'html', 15);
