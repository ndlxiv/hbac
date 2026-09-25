-- Editable copy for the public site (landing page + HBAAC page).
--
-- One JSON document per section, validated by the API before every write
-- (api/src/domain/site-content.ts). The public page reads this table and
-- nothing else; updated_by is only ever returned to editors.
--
-- Seeded with exactly what the pages showed as hard-coded constants, so the
-- site looks the same the moment this ships. The recruitment section is
-- seeded switched OFF: the 2026 round in those constants has already ended.
-- Generated from DEFAULT_SITE_CONTENT in shared/contract/src/site-content.ts.

CREATE TABLE site_content (
  section     TEXT    PRIMARY KEY CHECK (section IN ('about', 'activities', 'recruitment', 'competition')),
  data        TEXT    NOT NULL,
  updated_by  INTEGER REFERENCES members (id),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO site_content (section, data) VALUES
  ('about', '{"stats":[{"value":"120+","label":"Thành viên"},{"value":"2019","label":"Năm thành lập"},{"value":"30+","label":"Dự án & hoạt động"}]}'),
  ('activities', '{"items":[{"icon":"presentation","title":"Workshop & Training","body":"Chuỗi buổi học về SQL, Python, Power BI, tư duy phân tích — do thành viên và khách mời từ doanh nghiệp dẫn dắt."},{"icon":"trophy","title":"Cuộc thi HBAAC","body":"Sân chơi phân tích kinh doanh thường niên do CLB tổ chức, mở cho sinh viên toàn quốc."},{"icon":"code","title":"Dự án thực tế","body":"Nhóm nhỏ nhận bài toán thật từ doanh nghiệp hoặc cộng đồng, làm từ thu thập dữ liệu tới báo cáo cuối."},{"icon":"users","title":"Kết nối & Mentoring","body":"Gắn kết các khoá, kết nối cựu thành viên đang làm trong ngành để định hướng nghề nghiệp."}]}'),
  ('recruitment', '{"enabled":false,"season":"2026","intro":"Không yêu cầu kinh nghiệm phân tích từ trước. Điều chúng tôi tìm là sự tò mò với dữ liệu và sẵn sàng làm việc cùng nhau.","applyUrl":"https://forms.gle/","opensAt":"2026-09-01T00:00","closesAt":"2026-09-16T23:59","steps":[{"title":"Mở đơn đăng ký","at":"2026-09-01T00:00"},{"title":"Hạn nộp đơn","at":"2026-09-16T23:59"},{"title":"Phỏng vấn","at":"2026-09-19T08:00"},{"title":"Công bố kết quả","at":"2026-09-25T20:00"}]}'),
  ('competition', '{"season":"2026","tagline":"Giải phân tích kinh doanh dành cho sinh viên toàn quốc","registerUrl":"https://forms.gle/","opensAt":"2026-10-01T00:00","closesAt":"2026-10-19T23:59","highlights":[{"title":"Đề bài thật","body":"Case do doanh nghiệp tài trợ cung cấp, có dữ liệu thật."},{"title":"Thi theo đội","body":"3–4 thành viên, khuyến khích đội liên trường."},{"title":"Được training","body":"Buổi hướng dẫn miễn phí trước vòng loại."}],"timeline":[{"title":"Mở đăng ký","at":"2026-10-01T00:00","detail":"Đăng ký theo đội 3–4 người"},{"title":"Vòng loại","at":"2026-10-20T08:00","detail":"Bài test trắc nghiệm và tình huống ngắn"},{"title":"Vòng bán kết","at":"2026-11-05T08:00","detail":"Giải case thật từ doanh nghiệp tài trợ"},{"title":"Chung kết","at":"2026-11-25T08:00","detail":"Trình bày trước hội đồng giám khảo"}],"prizes":[{"place":"Quán quân","value":"20.000.000đ"},{"place":"Á quân","value":"10.000.000đ"},{"place":"Quý quân","value":"5.000.000đ"}],"faq":[{"q":"Ai được tham gia?","a":"Sinh viên đang theo học tại các trường đại học, cao đẳng trên toàn quốc. Không giới hạn ngành học."},{"q":"Cần kiến thức gì trước?","a":"Tư duy logic và sự quan tâm tới dữ liệu. Ban tổ chức có buổi training trước vòng loại cho tất cả thí sinh."},{"q":"Đội thi bao nhiêu người?","a":"Mỗi đội 3–4 thành viên, có thể đến từ nhiều trường khác nhau."},{"q":"Chi phí tham gia?","a":"Hoàn toàn miễn phí."}]}');

-- The communications team already runs the articles; the site copy is theirs too.
INSERT OR IGNORE INTO role_permissions (role_id, permission)
SELECT id, 'site.manage' FROM roles WHERE name = 'Ban truyền thông';
