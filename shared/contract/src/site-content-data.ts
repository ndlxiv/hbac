import type { AboutContent, ActivitiesContent } from './site-content.js';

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


/** The HBAAC page's key visual: the header warms it before the page is opened. */
export const HBAAC_KEY_VISUAL = "img/819802172e89a06b418353f7837f8806.jpg";
