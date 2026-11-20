import {
  ACTIVITY_ICONS, DEFAULT_SITE_CONTENT, EMPTY_HBAAC_EXTRAS, HBAAC_LIMITS, MAX_AUDIENCE, MAX_BENEFITS, MAX_PRIZES, MEDIA_KEY_PATTERN, SITE_SECTIONS,
  parseVideoUrl, vnTime,
  type AboutContent, type ActivitiesContent, type CaptionedImage, type CompetitionContent, type RecruitmentContent,
  type SiteContent, type SiteLogo, type SiteSection, type TimelineStep,
} from '@hbac/contract';
import type { Env } from '../env';
import { badRequest } from '../lib/errors';

/**
 * Public site copy: the anonymous read, and the validation every write goes
 * through.
 *
 * PUBLIC SURFACE. This file reads the site_content table and nothing else, and
 * a test holds it to that. Who last edited a section is editor-only and lives
 * in site-content-admin.ts.
 */

export async function getSiteContent(env: Env): Promise<SiteContent> {
  const { results } = await env.DB.prepare('SELECT section, data FROM site_content').all<{ section: string; data: string }>();
  const content: SiteContent = structuredClone(DEFAULT_SITE_CONTENT);
  for (const r of results) {
    if (!SITE_SECTIONS.includes(r.section as SiteSection)) continue;
    try {
      // Re-validated on read too: a row edited by hand in the console must
      // not be able to put a javascript: link on the public page.
      (content as unknown as Record<string, unknown>)[r.section] = sanitizeSection(r.section as SiteSection, JSON.parse(r.data));
    } catch {
      // Keep the default for a section that no longer validates.
    }
  }
  return content;
}

// --- Validation -------------------------------------------------------------

type Obj = Record<string, unknown>;

const obj = (v: unknown, where: string): Obj => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw badRequest(`${where}: dữ liệu không hợp lệ.`);
  return v as Obj;
};

function text(v: unknown, where: string, max: number, required = true): string {
  const s = String(v ?? '').trim();
  if (required && !s) throw badRequest(`${where}: không được để trống.`);
  if (s.length > max) throw badRequest(`${where}: tối đa ${max} ký tự.`);
  return s;
}

function list(v: unknown, where: string, min: number, max: number): unknown[] {
  if (!Array.isArray(v)) throw badRequest(`${where}: dữ liệu không hợp lệ.`);
  if (v.length < min) throw badRequest(min === max ? `${where}: cần đúng ${min} mục.` : `${where}: cần ít nhất ${min} mục.`);
  if (v.length > max) throw badRequest(min === max ? `${where}: cần đúng ${max} mục.` : `${where}: tối đa ${max} mục.`);
  return v;
}

/** https only: the page is https, and anything else could be javascript: or http mixed content. */
function httpsUrl(v: unknown, where: string): string {
  const s = text(v, where, 500);
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    throw badRequest(`${where}: liên kết không hợp lệ, dán URL đầy đủ bắt đầu bằng https://`);
  }
  if (u.protocol !== 'https:') throw badRequest(`${where}: liên kết phải bắt đầu bằng https://`);
  return s;
}

function when(v: unknown, where: string): string {
  const s = String(v ?? '').trim();
  if (Number.isNaN(vnTime(s))) throw badRequest(`${where}: ngày giờ không hợp lệ.`);
  return s;
}

function window_(opens: unknown, closes: unknown, where: string): { opensAt: string; closesAt: string } {
  const opensAt = when(opens, `${where} (mở)`);
  const closesAt = when(closes, `${where} (đóng)`);
  if (vnTime(closesAt) <= vnTime(opensAt)) throw badRequest(`${where}: thời điểm đóng phải sau thời điểm mở.`);
  return { opensAt, closesAt };
}

function steps(v: unknown, where: string, withDetail: boolean): TimelineStep[] {
  const out = list(v, where, 1, 10).map((raw, i) => {
    const o = obj(raw, `${where} #${i + 1}`);
    const step: TimelineStep = {
      title: text(o.title, `${where} #${i + 1} (tên)`, 80),
      at: when(o.at, `${where} #${i + 1} (ngày)`),
    };
    if (withDetail) step.detail = text(o.detail, `${where} #${i + 1} (mô tả)`, 200, false);
    return step;
  });
  // The page reads the timeline top to bottom as time passing.
  for (let i = 1; i < out.length; i++) {
    if (vnTime(out[i]!.at) < vnTime(out[i - 1]!.at)) {
      throw badRequest(`${where}: các mốc phải theo thứ tự thời gian (mốc #${i + 1} đang trước mốc #${i}).`);
    }
  }
  return out;
}

export function sanitizeAbout(v: unknown): AboutContent {
  const o = obj(v, 'Giới thiệu');
  return {
    stats: list(o.stats, 'Số liệu', 3, 3).map((raw, i) => {
      const s = obj(raw, `Số liệu #${i + 1}`);
      return { value: text(s.value, `Số liệu #${i + 1} (giá trị)`, 12), label: text(s.label, `Số liệu #${i + 1} (nhãn)`, 40) };
    }),
  };
}

export function sanitizeActivities(v: unknown): ActivitiesContent {
  const o = obj(v, 'Hoạt động');
  return {
    items: list(o.items, 'Hoạt động', 1, 8).map((raw, i) => {
      const a = obj(raw, `Hoạt động #${i + 1}`);
      const icon = String(a.icon ?? '');
      if (!(ACTIVITY_ICONS as readonly string[]).includes(icon)) throw badRequest(`Hoạt động #${i + 1}: icon không hợp lệ.`);
      return {
        icon: icon as ActivitiesContent['items'][number]['icon'],
        title: text(a.title, `Hoạt động #${i + 1} (tiêu đề)`, 60),
        body: text(a.body, `Hoạt động #${i + 1} (mô tả)`, 300),
      };
    }),
  };
}

export function sanitizeRecruitment(v: unknown): RecruitmentContent {
  const o = obj(v, 'Tuyển thành viên');
  if (typeof o.enabled !== 'boolean') throw badRequest('Tuyển thành viên: thiếu trạng thái bật/tắt.');
  return {
    enabled: o.enabled,
    season: text(o.season, 'Mùa tuyển', 20),
    intro: text(o.intro, 'Đoạn giới thiệu', 500),
    applyUrl: httpsUrl(o.applyUrl, 'Liên kết form đăng ký'),
    ...window_(o.opensAt, o.closesAt, 'Nhận đơn'),
    steps: steps(o.steps, 'Mốc tuyển', false),
    // Added 27/09/2026 for the /join page: absent in content saved before, which reads as empty.
    benefits: list(o.benefits ?? [], 'Được gì', 0, MAX_BENEFITS).map((raw, i) => {
      const b = obj(raw, `Được gì #${i + 1}`);
      return { title: text(b.title, `Được gì #${i + 1} (tiêu đề)`, 60), body: text(b.body, `Được gì #${i + 1} (mô tả)`, 200) };
    }),
    audience: list(o.audience ?? [], 'Tìm ai', 0, MAX_AUDIENCE).map((raw, i) => text(raw, `Tìm ai #${i + 1}`, 160)),
    faq: faqList(o.faq ?? []),
  };
}

function faqList(v: unknown): CompetitionContent['faq'] {
  return list(v, 'FAQ', 0, 20).map((raw, i) => {
    const f = obj(raw, `FAQ #${i + 1}`);
    return { q: text(f.q, `FAQ #${i + 1} (câu hỏi)`, 200), a: text(f.a, `FAQ #${i + 1} (trả lời)`, 1000) };
  });
}

export function sanitizeCompetition(v: unknown): CompetitionContent {
  const o = obj(v, 'HBAAC');
  return {
    season: text(o.season, 'Mùa thi', 20),
    tagline: text(o.tagline, 'Khẩu hiệu', 200),
    registerUrl: httpsUrl(o.registerUrl, 'Liên kết đăng ký'),
    ...window_(o.opensAt, o.closesAt, 'Đăng ký'),
    highlights: list(o.highlights, 'Điểm nổi bật', 3, 3).map((raw, i) => {
      const h = obj(raw, `Điểm nổi bật #${i + 1}`);
      const at = String(h.at ?? '').trim();
      return {
        title: text(h.title, `Điểm nổi bật #${i + 1} (tiêu đề)`, 60),
        body: text(h.body, `Điểm nổi bật #${i + 1} (mô tả)`, 200),
        // Plan AN: optional; absent in content saved before, which reads as empty.
        image: picture(h.image, `Vòng ${i + 1}`),
        when: text(h.when, `Vòng ${i + 1} (ngày)`, 60, false),
        at: at ? when(at, `Vòng ${i + 1} (bắt đầu)`) : '',
      };
    }),
    timeline: steps(o.timeline, 'Lịch trình', true),
    prizes: list(o.prizes, 'Giải thưởng', 1, MAX_PRIZES).map((raw, i) => {
      const p = obj(raw, `Giải #${i + 1}`);
      return { place: text(p.place, `Giải #${i + 1} (hạng)`, 40), value: text(p.value, `Giải #${i + 1} (giá trị)`, 40) };
    }),
    faq: faqList(o.faq),
    ...recap(o),
    ...hbaacExtras(o),
  };
}

// --- Plan AN: the parts of the HBAAC page added on 30/09/2026 ---------------

/**
 * A library picture: its key, never a URL. The page builds the address out of it,
 * so nothing typed here can point a visitor's browser anywhere else.
 */
function picture(v: unknown, where: string, required = false): string {
  const s = String(v ?? '').trim();
  if (!s) {
    if (required) throw badRequest(`${where}: chọn một ảnh trong thư viện.`);
    return '';
  }
  if (!MEDIA_KEY_PATTERN.test(s)) throw badRequest(`${where}: ảnh phải chọn từ thư viện.`);
  return s;
}

function captioned(v: unknown, where: string, max: number): CaptionedImage[] {
  return list(v ?? [], where, 0, max).map((raw, i) => {
    const o = obj(raw, `${where} #${i + 1}`);
    const note = text(o.note, `${where} #${i + 1} (dòng phụ)`, 120, false);
    return {
      image: picture(o.image, `${where} #${i + 1}`, true),
      caption: text(o.caption, `${where} #${i + 1} (chú thích)`, 120, false),
      ...(note ? { note } : {}),
    };
  });
}

function logos(v: unknown, where: string, max: number): SiteLogo[] {
  return list(v ?? [], where, 0, max).map((raw, i) => {
    const o = obj(raw, `${where} #${i + 1}`);
    return { name: text(o.name, `${where} #${i + 1} (tên)`, 80), image: picture(o.image, `${where} #${i + 1}`) };
  });
}

function optionalHttps(v: unknown, where: string): string {
  return String(v ?? '').trim() ? httpsUrl(v, where) : '';
}

function hbaacExtras(o: Obj): typeof EMPTY_HBAAC_EXTRAS {
  const L = HBAAC_LIMITS;
  const training = obj(o.training ?? {}, 'Training');
  const contact = obj(o.contact ?? {}, 'Liên hệ');
  const mailbox = text(contact.mailbox, 'Hộp thư liên hệ', 120, false);
  if (mailbox && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mailbox)) throw badRequest('Hộp thư liên hệ: không đúng định dạng.');
  return {
    introTitle: text(o.introTitle, 'Tiêu đề giới thiệu', 120, false),
    intro: text(o.intro, 'Đoạn giới thiệu', 600, false),
    chips: list(o.chips ?? [], 'Nhãn ngắn', 0, L.chips).map((raw, i) => text(raw, `Nhãn ngắn #${i + 1}`, 40)),
    keyVisual: picture(o.keyVisual, 'Ảnh nền'),
    registerPoster: picture(o.registerPoster, 'Poster đăng ký'),
    recapPoster: picture(o.recapPoster, 'Ảnh chờ video recap'),
    stats: list(o.stats ?? [], 'Con số', 0, L.stats).map((raw, i) => {
      const x = obj(raw, `Con số #${i + 1}`);
      return { value: text(x.value, `Con số #${i + 1} (giá trị)`, 16), label: text(x.label, `Con số #${i + 1} (nhãn)`, 60) };
    }),
    photos: captioned(o.photos, 'Ảnh giới thiệu', L.photos),
    organizers: captioned(o.organizers, 'Đơn vị tổ chức', L.organizers),
    patrons: logos(o.patrons, 'Bảo trợ chuyên môn', L.patrons),
    sponsorTiers: list(o.sponsorTiers ?? [], 'Hạng tài trợ', 0, L.tiers).map((raw, i) => {
      const t = obj(raw, `Hạng tài trợ #${i + 1}`);
      const tier = text(t.tier, `Hạng tài trợ #${i + 1} (tên hạng)`, 60);
      return { tier, logos: logos(t.logos, tier, L.logosPerTier) };
    }),
    judges: list(o.judges ?? [], 'Giám khảo', 0, L.judges).map((raw, i) => {
      const j = obj(raw, `Giám khảo #${i + 1}`);
      return {
        image: picture(j.image, `Giám khảo #${i + 1}`, true),
        name: text(j.name, `Giám khảo #${i + 1} (tên)`, 80),
        title: text(j.title, `Giám khảo #${i + 1} (chức danh)`, 200, false),
      };
    }),
    training: {
      image: picture(training.image, 'Training'),
      title: text(training.title, 'Training (tiêu đề)', 120, false),
      body: text(training.body, 'Training (mô tả)', 400, false),
    },
    finalists: list(o.finalists ?? [], 'Đội chung kết', 0, L.finalists).map((raw, i) => {
      const f = obj(raw, `Đội chung kết #${i + 1}`);
      return {
        image: picture(f.image, `Đội chung kết #${i + 1}`),
        team: text(f.team, `Đội chung kết #${i + 1} (tên đội)`, 60),
        award: text(f.award, `Đội chung kết #${i + 1} (giải)`, 80, false),
        schools: text(f.schools, `Đội chung kết #${i + 1} (trường)`, 120, false),
      };
    }),
    moments: captioned(o.moments, 'Khoảnh khắc', L.moments),
    albumUrl: optionalHttps(o.albumUrl, 'Link album'),
    registerNote: text(o.registerNote, 'Ghi chú đăng ký', 300, false),
    soloNote: text(o.soloNote, 'Chưa có đội', 200, false),
    rulesUrl: optionalHttps(o.rulesUrl, 'Liên kết thể lệ'),
    recapLength: text(o.recapLength, 'Thời lượng video', 12, false),
    closingNote: text(o.closingNote, 'Lời cảm ơn cuối mùa', 300, false),
    summaryUrl: optionalHttps(o.summaryUrl, 'Liên kết bài tổng kết'),
    prizeImage: picture(o.prizeImage, 'Ảnh cúp'),
    contact: {
      mailbox,
      fanpageUrl: optionalHttps(contact.fanpageUrl, 'Link Fanpage'),
      location: text(contact.location, 'Địa điểm liên hệ', 120, false),
    },
  };
}

/** Optional recap video. Absent in content saved before it existed, which reads as "none". */
function recap(o: Obj): { recapVideoUrl: string; recapTitle: string } {
  const url = String(o.recapVideoUrl ?? '').trim();
  const title = text(o.recapTitle, 'Tiêu đề video recap', 120, false);
  if (!url) return { recapVideoUrl: '', recapTitle: title };
  if (url.length > 500 || !parseVideoUrl(url)) {
    throw badRequest('Video recap: chỉ nhận liên kết YouTube (youtube.com, youtu.be) hoặc video Facebook, bắt đầu bằng https://');
  }
  return { recapVideoUrl: url, recapTitle: title };
}

export function sanitizeSection(section: SiteSection, data: unknown): SiteContent[SiteSection] {
  switch (section) {
    case 'about':
      return sanitizeAbout(data);
    case 'activities':
      return sanitizeActivities(data);
    case 'recruitment':
      return sanitizeRecruitment(data);
    case 'competition':
      return sanitizeCompetition(data);
    default:
      throw badRequest('Mục nội dung không tồn tại.');
  }
}
