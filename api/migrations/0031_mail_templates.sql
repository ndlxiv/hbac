-- Plan AM: mail templates the club edits on the web, instead of four fixed in
-- code. The four that were (event, partner, recruitment, HBAAC) are the first
-- rows, as they were, and can now be changed or deleted like any other.
-- `style` is the mail's frame (accent colour, top line, bottom line) as JSON,
-- '{}' for the defaults.
CREATE TABLE mail_templates (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  subject     TEXT    NOT NULL DEFAULT '',
  body        TEXT    NOT NULL DEFAULT '',
  style       TEXT    NOT NULL DEFAULT '{}',
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_by  INTEGER REFERENCES members (id) ON DELETE SET NULL,
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
);

INSERT INTO mail_templates (name, subject, body, sort_order) VALUES
  ('Sự kiện CLB', '[HBAC] Thông tin sự kiện {{Tên sự kiện}}', 'Xin chào {{Họ tên}},

HBAC xác nhận bạn đã đăng ký tham gia **{{Tên sự kiện}}**.

- **Thời gian:** {{Thời gian}}
- **Địa điểm:** {{Địa điểm}}

Trân trọng,
HBAC', 1),
  ('Đối tác, nhà tài trợ', '[HBAC] Thư mời hợp tác cùng HBAC', 'Kính gửi {{Người nhận}},

HUST Business Analytics Club (HBAC) trân trọng gửi tới **{{Đơn vị}}** lời mời đồng hành cùng các hoạt động của câu lạc bộ.

## Về HBAC

Câu lạc bộ học thuật về phân tích kinh doanh và dữ liệu tại Đại học Bách khoa Hà Nội.

## Đề xuất hợp tác

{{Nội dung đề xuất}}

Rất mong nhận được phản hồi từ quý đơn vị.

Trân trọng,
HBAC', 2),
  ('Tuyển thành viên', '[HBAC] Xác nhận đơn ứng tuyển của {{Họ tên}}', 'Xin chào {{Họ tên}},

HBAC đã nhận được đơn ứng tuyển của bạn.

**Vòng tiếp theo:** {{Vòng tiếp theo}}

Ban nhân sự sẽ liên hệ với bạn qua email này.

Trân trọng,
HBAC', 3),
  ('Đăng ký HBAAC', '[HBAAC] Xác nhận đăng ký đội {{Tên đội}}', 'Xin chào {{Họ tên}},

Đội **{{Tên đội}}** đã đăng ký thành công cuộc thi **HBAAC**.

| Mục | Thông tin |
| --- | --- |
| Tên đội | {{Tên đội}} |
| Trưởng nhóm | {{Họ tên}} |

Thông tin vòng thi sẽ được gửi tới email này.

Trân trọng,
Ban tổ chức HBAAC', 4)
;
