import type { AboutContent, ActivitiesContent, RecruitmentContent } from './site-content.js';

/**
 * What the public pages show (Plan CJ, 27/11/2026), fixed in the code as production showed it the day it stopped being
 * edited on the web; to change it, edit these files and deploy. Pictures are library keys (img/…), served by the public
 * media route and kept by the library while named here.
 *
 * Split by where it is read, so the home page's first load carries only its own words: this file (home page, header,
 * footer), site-content-hbaac.ts (the HBAAC page, loaded with it), site-content-all.ts (all of it, for the server and
 * the pages loaded later).
 */

export const SITE_ABOUT: AboutContent = {
  "stats": [
    {
      "value": "60+",
      "label": "Thành viên"
    },
    {
      "value": "2022",
      "label": "Năm thành lập"
    },
    {
      "value": "10+",
      "label": "Dự án & hoạt động"
    }
  ]
};

export const SITE_ACTIVITIES: ActivitiesContent = {
  "items": [
    {
      "icon": "presentation",
      "title": "Workshop & Training",
      "body": "Chuỗi buổi học về SQL, Python, Power BI, tư duy phân tích do khách mời tới  từ các doanh nghiệp dẫn dắt."
    },
    {
      "icon": "trophy",
      "title": "Cuộc thi HBAAC",
      "body": "Sân chơi phân tích kinh doanh thường niên do CLB tổ chức dành cho sinh viên trên toàn quốc."
    },
    {
      "icon": "code",
      "title": "Dự án thực tế",
      "body": "Xây dựng các nhóm nhỏ để giải quyết các vấn đề,  nghiên cứu về 1 chủ đề  từ cộng đồng, nội bộ CLB."
    },
    {
      "icon": "users",
      "title": "Kết nối & Mentoring",
      "body": "Gắn kết các khoá, kết nối cựu thành viên để định hướng nghề nghiệp cho các thành viên trong CLB."
    }
  ]
};

export const SITE_RECRUITMENT: RecruitmentContent = {
  "enabled": false,
  "season": "2026",
  "intro": "Không yêu cầu kinh nghiệm phân tích từ trước. Điều chúng tôi tìm là sự tò mò với dữ liệu và sẵn sàng làm việc cùng nhau.",
  "applyUrl": "https://forms.gle/",
  "opensAt": "2026-09-01T00:00",
  "closesAt": "2026-09-16T23:59",
  "steps": [
    {
      "title": "Mở đơn đăng ký",
      "at": "2026-09-01T00:00"
    },
    {
      "title": "Hạn nộp đơn",
      "at": "2026-09-16T23:59"
    },
    {
      "title": "Phỏng vấn",
      "at": "2026-09-19T08:00"
    },
    {
      "title": "Công bố kết quả",
      "at": "2026-09-25T20:00"
    }
  ],
  "benefits": [
    {
      "title": "Học phân tích dữ liệu bài bản",
      "body": "Workshop SQL, Python, Power BI và tư duy phân tích kinh doanh, học cùng anh chị khoá trên và khách mời từ doanh nghiệp."
    },
    {
      "title": "Làm dự án thật",
      "body": "Nhóm nhỏ nhận bài toán từ doanh nghiệp hoặc cộng đồng, làm từ thu thập dữ liệu tới báo cáo cuối."
    },
    {
      "title": "Tổ chức cuộc thi toàn quốc",
      "body": "Cùng tổ chức HBAAC cho sinh viên cả nước, rèn kỹ năng làm việc nhóm và quản lý dự án."
    },
    {
      "title": "Kết nối và định hướng",
      "body": "Gặp cựu thành viên đang làm trong ngành dữ liệu, nghe chia sẻ về học tập và nghề nghiệp."
    }
  ],
  "audience": [
    "Sinh viên Đại học Bách khoa Hà Nội, mọi ngành, mọi khoá.",
    "Tò mò với dữ liệu và thích tìm câu trả lời từ những con số.",
    "Không cần kinh nghiệm phân tích từ trước, chỉ cần sẵn sàng học.",
    "Dành được vài buổi mỗi tuần cho hoạt động của CLB."
  ],
  "faq": [
    {
      "q": "Mình học ngành khác có tham gia được không?",
      "a": "Được. HBAC có thành viên từ nhiều ngành; điều quan trọng là bạn quan tâm tới dữ liệu và sẵn sàng học."
    },
    {
      "q": "Có cần biết lập trình trước không?",
      "a": "Không bắt buộc. Thành viên mới được hướng dẫn từ đầu qua các buổi workshop của CLB."
    },
    {
      "q": "Quy trình tuyển gồm những bước nào?",
      "a": "Nộp đơn online, phỏng vấn, rồi nhận kết quả. Các mốc cụ thể nằm ở phần Quy trình tuyển trên trang này."
    },
    {
      "q": "Mỗi năm HBAC tuyển mấy đợt?",
      "a": "Mỗi năm một đợt, thường vào đầu năm học. Theo dõi Fanpage của HBAC để nhận thông báo sớm nhất."
    }
  ]
};

/** The HBAAC page's key visual: the header warms it before the page is opened. */
export const HBAAC_KEY_VISUAL = "img/819802172e89a06b418353f7837f8806.jpg";
