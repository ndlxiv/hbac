import type { SiteContent } from './site-content.js';

/**
 * What the public pages show (Plan CJ, 27/11/2026): the home page, Tuyển thành viên and HBAAC. Fixed in the code, as
 * production showed it the day it stopped being edited on the web; to change it, edit this file and deploy. Pictures
 * are library keys (img/…), served by the public media route and kept by the library while named here.
 */
export const SITE_CONTENT: SiteContent = {
  "about": {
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
  },
  "activities": {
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
  },
  "recruitment": {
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
  },
  "competition": {
    "season": "2026",
    "tagline": "Cuộc thi phân tích dữ liệu và ứng dụng AI dành cho sinh viên cao đẳng, đại học trên cả nước.",
    "registerUrl": "https://forms.gle/",
    "opensAt": "2026-05-01T00:00",
    "closesAt": "2026-05-16T23:59",
    "highlights": [
      {
        "title": "The Opening",
        "body": "Vòng mở màn của cuộc thi, kiểm tra nền tảng về phân tích dữ liệu và kinh doanh.",
        "image": "",
        "when": "Đăng ký 01/05 – 16/05/2026",
        "at": "2026-05-01T00:00"
      },
      {
        "title": "Data Modeling Hackathon",
        "body": "Dự báo nhu cầu 56 ngày cho 15.972 mã phụ tùng ô tô từ gần 5 năm dữ liệu giao dịch thật, chấm bằng WRMSSE.",
        "image": "",
        "when": "17/05 – 21/05/2026, Kaggle",
        "at": "2026-05-17T20:00"
      },
      {
        "title": "Pitching & Demonstration",
        "body": "Top 5 đội biến mô hình thành sản phẩm dữ liệu cho doanh nghiệp, demo trực tiếp, 15 phút thuyết trình và 5 phút hỏi đáp.",
        "image": "",
        "when": "18:00, 29/05/2026, Hội trường B1",
        "at": "2026-05-29T18:00"
      }
    ],
    "timeline": [
      {
        "title": "Mở đơn đăng ký",
        "at": "2026-05-01T00:00",
        "detail": "Đăng ký theo đội, tối đa 4 thành viên"
      },
      {
        "title": "Đóng đơn đăng ký",
        "at": "2026-05-15T23:59",
        "detail": ""
      },
      {
        "title": "Vòng 2: Data Modeling Hackathon",
        "at": "2026-05-17T20:00",
        "detail": "Dự báo nhu cầu phụ tùng ô tô trên Kaggle, tối đa 5 lượt nộp mỗi ngày"
      },
      {
        "title": "Hạn nộp Vòng 2",
        "at": "2026-05-21T23:59",
        "detail": "Công bố 5 đội vào chung kết ngay sau hạn nộp"
      },
      {
        "title": "Hạn nộp bài Chung kết",
        "at": "2026-05-28T20:00",
        "detail": "Báo cáo tối đa 10 trang, slide trình bày và sản phẩm demo"
      },
      {
        "title": "Chung kết",
        "at": "2026-05-29T18:00",
        "detail": "ĐHBK Hà Nội"
      }
    ],
    "prizes": [
      {
        "place": "Quán quân",
        "value": "10.000.000 đ"
      },
      {
        "place": "Á quân",
        "value": "5.000.000 đ"
      },
      {
        "place": "Quý quân",
        "value": "3.000.000 đ"
      },
      {
        "place": "Giải Khuyến khích (2 đội)",
        "value": "1.000.000 đ/đội"
      },
      {
        "place": "Đội thi được yêu thích nhất",
        "value": "1.000.000 đ"
      }
    ],
    "faq": [
      {
        "q": "Ai được tham gia?",
        "a": "Sinh viên đang theo học tại các trường cao đẳng, đại học trên cả nước, quan tâm tới phân tích dữ liệu, công nghệ và ứng dụng dữ liệu. Không giới hạn ngành học."
      },
      {
        "q": "Đội thi bao nhiêu người?",
        "a": "Tối đa 4 thành viên. Mỗi người chỉ tham gia một đội, và tên đội trên Kaggle phải trùng với tên đã đăng ký."
      },
      {
        "q": "Làm sao để vào chung kết?",
        "a": "5 đội có điểm tổng cao nhất vào chung kết. Điểm tổng gồm 80% thứ hạng WRMSSE trên bảng xếp hạng Private của Vòng 2 và 20% điểm bài trắc nghiệm."
      },
      {
        "q": "Có được dùng dữ liệu hay mô hình bên ngoài không?",
        "a": "Được. Dữ liệu ngoài, mô hình huấn luyện sẵn và thư viện mã nguồn mở đều được dùng, đội tự chịu trách nhiệm về bản quyền. Không được chia sẻ riêng mã hay dữ liệu giữa các đội."
      },
      {
        "q": "Chung kết diễn ra thế nào?",
        "a": "Mỗi đội có tối đa 15 phút thuyết trình và 5 phút hỏi đáp. Chấm điểm: 40% kỹ thuật, 30% sản phẩm, 20% lộ trình triển khai, 10% trình bày và hỏi đáp."
      }
    ],
    "recapVideoUrl": "https://youtu.be/HM7cyKF9oCE",
    "recapTitle": "Đêm chung kết HUST Business Analytics & AI Challenge",
    "introTitle": "Từ dữ liệu tới sản phẩm dữ liệu cho doanh nghiệp",
    "intro": "Cuộc thi học thuật về phân tích dữ liệu và ứng dụng trí tuệ nhân tạo do HBAC tổ chức dưới sự bảo trợ của Trường Kinh tế, ĐHBK Hà Nội.",
    "chips": [
      "Đội tối đa 4 người",
      "Sinh viên toàn quốc",
      "Không giới hạn ngành"
    ],
    "keyVisual": "img/819802172e89a06b418353f7837f8806.jpg",
    "registerPoster": "img/a33ca3893e9c4b09e1e955bb783fa704.jpg",
    "recapPoster": "img/baa177b168615473b8c8973de48f84a7.jpg",
    "stats": [
      {
        "value": "325.000+",
        "label": "lượt xem"
      },
      {
        "value": "4.300+",
        "label": "lượt tương tác"
      },
      {
        "value": "350+",
        "label": "thí sinh đăng ký tham gia"
      },
      {
        "value": "200+",
        "label": "khán giả cổ vũ đêm chung kết"
      }
    ],
    "photos": [
      {
        "image": "img/baa177b168615473b8c8973de48f84a7.jpg",
        "caption": "Toàn thể chung kết HBAAC 2026"
      },
      {
        "image": "img/ae0cf6fa4b3457cd72bd450069310822.jpg",
        "caption": "Các đội pitching trước hội đồng"
      },
      {
        "image": "img/86725f818a5a397e9607db06297ea1da.jpg",
        "caption": "Hội đồng giám khảo chung kết"
      },
      {
        "image": "img/2304c56036dd96d8b4cdf3527dbb7166.jpg",
        "caption": "Đội LGPT nhận giải quán quân"
      }
    ],
    "organizers": [
      {
        "image": "img/3c13231f7ae1349b081ba01b1de5c467.jpg",
        "caption": "HBAC, CLB Phân tích Kinh doanh Bách khoa"
      },
      {
        "image": "img/8eb2bb27b8f856ce8b68155b91a3ca2f.jpg",
        "caption": "Trường Kinh tế, Đại học Bách khoa Hà Nội"
      }
    ],
    "patrons": [
      {
        "name": "Tomorrow Marketers",
        "image": "img/345f81f5385b93eddea3905cc0e31b4f.png"
      },
      {
        "name": "FSS (Financial Software Solutions)",
        "image": "img/02e6dfe3c35115c918a74f9b712dc927.png"
      }
    ],
    "sponsorTiers": [
      {
        "tier": "Kim cương & Bảo trợ chuyên môn",
        "logos": [
          {
            "name": "Tomorrow Marketers",
            "image": "img/345f81f5385b93eddea3905cc0e31b4f.png"
          }
        ]
      },
      {
        "tier": "Vàng",
        "logos": [
          {
            "name": "Navigos Group",
            "image": "img/688d7219cc4433139fc0755c8bdbda5f.png"
          },
          {
            "name": "Upzi",
            "image": "img/8ca818f1c59ab68646ba2deae300897c.png"
          },
          {
            "name": "TOEIC DOC",
            "image": "img/e311e250b1239b04824222c85eaea8a3.png"
          },
          {
            "name": "Lead Consulting",
            "image": "img/cac0a08dfec6f4d6d2447a0fda00bf12.png"
          }
        ]
      },
      {
        "tier": "Bạc",
        "logos": [
          {
            "name": "iConnex",
            "image": "img/1e5b0132d4b28983a053300e3e53ca30.png"
          },
          {
            "name": "IZONE IELTS Chiến Lược",
            "image": "img/43d08d43272389e3c816b86e38fecc88.png"
          }
        ]
      },
      {
        "tier": "Đồng hành",
        "logos": [
          {
            "name": "Eduwing Global",
            "image": "img/410822a53d98e442c7f9a42b760ca8ec.png"
          },
          {
            "name": "ST Lighthouse",
            "image": "img/cc2317b85fceee8188a03316193c2a12.png"
          },
          {
            "name": "PREP",
            "image": "img/aa6965ae6000dd5edac03088d1e41982.png"
          }
        ]
      },
      {
        "tier": "Bảo trợ chuyên môn",
        "logos": [
          {
            "name": "FSS (Financial Software Solutions)",
            "image": "img/02e6dfe3c35115c918a74f9b712dc927.png"
          }
        ]
      },
      {
        "tier": "Bảo trợ nền tảng",
        "logos": [
          {
            "name": "Base.vn",
            "image": "img/d910928f5f3f470e5332d85eb8725793.png"
          },
          {
            "name": "Quickom",
            "image": "img/9c0643881d884bb8040ef0681821f353.png"
          }
        ]
      },
      {
        "tier": "Bảo trợ truyền thông",
        "logos": [
          {
            "name": "YBOX.VN",
            "image": "img/6b9881e40693938c09f227491aacfefe.png"
          },
          {
            "name": "Advertising Vietnam",
            "image": "img/97588c36fe0afcf0871d023c807e13ed.png"
          },
          {
            "name": "DOL English",
            "image": "img/5037cf107e5542604e7923db7a173c8e.png"
          },
          {
            "name": "Edu2Review",
            "image": "img/96b89718575713576be39587971fdf92.png"
          },
          {
            "name": "Quickom",
            "image": "img/9c0643881d884bb8040ef0681821f353.png"
          },
          {
            "name": "ST Lighthouse",
            "image": "img/cc2317b85fceee8188a03316193c2a12.png"
          }
        ]
      }
    ],
    "judges": [
      {
        "image": "img/b698f4981cde5815060408dc23de7e14.jpg",
        "name": "TS. Hà Thị Thư Trang",
        "title": "Giám đốc Chương trình đào tạo Phân tích Kinh doanh, Trường Kinh tế, ĐHBK Hà Nội"
      },
      {
        "image": "img/fd0980b2f2d6ade35ad79134e7c064ae.jpg",
        "name": "Vũ Minh Hoàng",
        "title": "Chuyên gia Khoa học dữ liệu và Trí tuệ nhân tạo tại Viettel"
      },
      {
        "image": "img/64e81f3fe0363b0b8d12a632e9cbe004.jpg",
        "name": "ThS. Phạm Minh Quang",
        "title": "Founder và CEO Tomorrow Marketers Academy"
      },
      {
        "image": "img/0a7dac210f76c52135547379fff00ed2.jpg",
        "name": "Ngô Đoàn Kiên",
        "title": "Risk Data Scientist tại VPBank, Đại sứ Women in Data Science (WiDS) tại Việt Nam"
      }
    ],
    "training": {
      "image": "img/39fc3a650fc9f9210d33b9489d1a73b7.jpg",
      "title": "Forecasting 101 cùng TS. Nguyễn Trường Giang",
      "body": "Buổi training online cho các đội trước Data Modeling Hackathon, do tiến sĩ chuyên ngành Computational & Quantum Modeling tại NUS dẫn dắt."
    },
    "finalists": [
      {
        "image": "img/f8fccb10b212ed9c091e0b30abc0fc03.jpg",
        "team": "LGPT",
        "award": "Quán quân",
        "schools": "ĐH Bách khoa Hà Nội"
      },
      {
        "image": "img/69b1933396b9c965851f0a30d96950f6.jpg",
        "team": "DEALIGHT",
        "award": "Á quân",
        "schools": "ĐH Ngoại thương, ĐHBK Hà Nội"
      },
      {
        "image": "img/25b69501a701878798a5890a64971190.jpg",
        "team": "MEOMEO",
        "award": "Quý quân",
        "schools": "ĐH Bách khoa Hà Nội"
      },
      {
        "image": "img/c7092dbaa80c253420df61de3207b8da.jpg",
        "team": "Tiên Nữ Công Nghệ",
        "award": "Khuyến khích và Được yêu thích nhất",
        "schools": "UEL, FTU2, ĐH KHTN TP.HCM"
      },
      {
        "image": "img/411d65fac72a1cd626ff7704f3ebbdfe.jpg",
        "team": "FOTY",
        "award": "Khuyến khích",
        "schools": "ĐH Bách khoa Hà Nội"
      }
    ],
    "moments": [
      {
        "image": "img/baa177b168615473b8c8973de48f84a7.jpg",
        "caption": "Khép lại mùa đầu tiên",
        "note": "Thí sinh, giám khảo và Ban tổ chức sau lễ trao giải"
      },
      {
        "image": "img/6c21bd108820b8deaf47cb4156083638.jpg",
        "caption": "Đội LGPT nhận giải quán quân"
      },
      {
        "image": "img/488da55008468e5fb54a4dda2a0d65b7.jpg",
        "caption": "Đội Tiên Nữ Công Nghệ với giải thưởng"
      },
      {
        "image": "img/ae0cf6fa4b3457cd72bd450069310822.jpg",
        "caption": "Một đội thuyết trình, đồng hồ đếm giờ trên màn hình"
      },
      {
        "image": "img/54ade3931dd6351505b000b2f5f3b54c.jpg",
        "caption": "Giám khảo đặt câu hỏi cho đội thi"
      },
      {
        "image": "img/0e8a84e3c5b9dd280dbbcdf5d75e5356.jpg",
        "caption": "Đại diện nhà tài trợ kim cương Tomorrow Marketers phát biểu"
      }
    ],
    "albumUrl": "",
    "registerNote": "Đăng ký theo đội, tối đa 4 thành viên. Mỗi người chỉ tham gia một đội, và tên đội trên Kaggle phải trùng với tên đã đăng ký.",
    "soloNote": "Đăng ký cá nhân, Ban tổ chức sẽ ghép đội cho bạn.",
    "rulesUrl": "",
    "recapLength": "3:11",
    "closingNote": "Đêm chung kết cuộc thi học thuật đầu tiên của HBAC đã diễn ra tối 29/05 tại Hội trường B1. Cảm ơn các đội, giám khảo và nhà tài trợ. Hẹn gặp lại ở mùa sau!",
    "summaryUrl": "https://www.facebook.com/share/p/1BPLjmQbFd/",
    "prizeImage": "img/f6dc4bce90ef1bef2813862812dc5fde.jpg",
    "contact": {
      "mailbox": "hustbusinessanalyticsclub.hbac@gmail.com",
      "fanpageUrl": "https://www.facebook.com/hbac.bkhn",
      "location": "C9-410, Đại học Bách khoa Hà Nội"
    }
  }
};

/** Whether the public pages show a library picture (its key appears in them): the library keeps its file. */
export function siteContentUses(key: string): boolean {
  return Boolean(key) && JSON.stringify(SITE_CONTENT).includes(key);
}
