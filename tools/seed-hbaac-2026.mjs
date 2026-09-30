#!/usr/bin/env node
/**
 * Puts the HBAAC 2026 content on the HBAAC page (Plan AN):
 *
 *   node tools/seed-hbaac-2026.mjs local        the database of `npm run dev`
 *   node tools/seed-hbaac-2026.mjs staging      staging.hbac.io.vn
 *   node tools/seed-hbaac-2026.mjs production --yes-production
 *
 * 1. Uploads the pictures from assets/_web (the folder is kept out of git) to
 *    the bucket, content-addressed exactly as the app does it (img/<first 16
 *    bytes of the SHA-256>.<ext>), and lists them in the library.
 * 2. Writes the competition section: the parts Plan AN added, over the season's
 *    own copy. Local and staging take that copy from production's public page
 *    (anonymous, read only); production keeps its own and gains only the new parts.
 * 3. Reads the public page back and checks the new parts are there: the server
 *    re-validates on read, so content it would refuse shows as missing here.
 *
 * Every step can be run again: an existing picture is skipped, the section is
 * replaced with the same content.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = fileURLToPath(new URL('../api/', import.meta.url));
const ASSETS = fileURLToPath(new URL('../assets/_web/', import.meta.url));
const TARGETS = {
  local: { db: 'hbac', bucket: 'hbac-media', flags: ['--local'], page: 'http://localhost:8787' },
  staging: { db: 'hbac-staging', bucket: 'hbac-media-staging', flags: ['--remote', '--env', 'staging'], page: 'https://staging.hbac.io.vn' },
  production: { db: 'hbac', bucket: 'hbac-media', flags: ['--remote'], page: 'https://hbac.io.vn' },
};

const name = process.argv[2];
const target = TARGETS[name];
if (!target) throw new Error('Cách dùng: node tools/seed-hbaac-2026.mjs local|staging|production');
if (name === 'production' && !process.argv.includes('--yes-production')) {
  throw new Error('Từ chối: ghi lên production cần thêm --yes-production (chỉ khi anh đã duyệt).');
}

const wrangler = (args) => execFileSync('npx', ['wrangler', ...args], { cwd: API, stdio: ['ignore', 'pipe', 'pipe'] }).toString();
const sql = (command) => JSON.parse(wrangler(['d1', 'execute', target.db, ...target.flags, '--json', '--command', command]))[0].results;
const q = (v) => `'${String(v).replace(/'/g, "''")}'`;

// --- 1. Pictures ---------------------------------------------------------------

const MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const keys = new Map();

/** The library key of a file, as api/src/lib/image.ts computes it. */
function keyOf(file) {
  const bytes = readFileSync(join(ASSETS, file));
  const ext = file.endsWith('.png') ? 'png' : file.endsWith('.webp') ? 'webp' : 'jpg';
  const hex = createHash('sha256').update(bytes).digest('hex').slice(0, 32);
  return { key: `img/${hex}.${ext}`, ext, size: bytes.length };
}

function img(file) {
  if (!keys.has(file)) keys.set(file, keyOf(file));
  return keys.get(file).key;
}

// --- 2. The content ------------------------------------------------------------

const logo = (file, name) => ({ name, image: img(`logos/${file}.png`) });

// Word for word as the latest mock (Claude Design canvas, tab Cuộc thi HBAAC).
const extras = {
  closesAt: '2026-05-16T23:59',
  highlights: [
    {
      title: 'Vòng 1 · The Opening',
      body: 'Vòng mở màn của cuộc thi, kiểm tra nền tảng về phân tích dữ liệu và kinh doanh.',
      image: img('round-1.jpg'),
      when: 'Đăng ký 01/05 – 16/05/2026',
      at: '2026-05-01T00:00',
    },
    {
      title: 'Vòng 2 · Data Modeling Hackathon',
      body: 'Dự báo nhu cầu 56 ngày cho 15.972 mã phụ tùng ô tô từ gần 5 năm dữ liệu giao dịch thật, chấm bằng WRMSSE.',
      image: img('round-2.jpg'),
      when: '17/05 – 21/05/2026 · Kaggle',
      at: '2026-05-17T20:00',
    },
    {
      title: 'Vòng 3 · Pitching & Demonstration',
      body: 'Top 5 đội biến mô hình thành sản phẩm dữ liệu cho doanh nghiệp, demo trực tiếp, 15 phút thuyết trình và 5 phút hỏi đáp.',
      image: img('round-3.jpg'),
      when: '18:00, 29/05/2026 · Hội trường B1',
      at: '2026-05-29T18:00',
    },
  ],
  recapTitle: 'Đêm chung kết HUST Business Analytics & AI Challenge',
  recapLength: '3:11',
  introTitle: 'Từ dữ liệu tới sản phẩm dữ liệu cho doanh nghiệp',
  intro: 'Cuộc thi học thuật về phân tích dữ liệu và ứng dụng trí tuệ nhân tạo do HBAC tổ chức dưới sự bảo trợ của Trường Kinh tế, ĐHBK Hà Nội.',
  chips: ['Đội tối đa 4 người', 'Sinh viên toàn quốc', 'Không giới hạn ngành'],
  registerNote: 'Đăng ký theo đội, tối đa 4 thành viên. Mỗi người chỉ tham gia một đội, và tên đội trên Kaggle phải trùng với tên đã đăng ký.',
  soloNote: 'Đăng ký cá nhân, Ban tổ chức sẽ ghép đội cho bạn.',
  rulesUrl: '',
  closingNote:
    'Đêm chung kết cuộc thi học thuật đầu tiên của HBAC đã diễn ra tối 29/05 tại Hội trường B1. Cảm ơn các đội, giám khảo và nhà tài trợ. Hẹn gặp lại ở mùa sau!',
  summaryUrl: '',
  albumUrl: '',
  prizeImage: img('trophy.jpg'),
  keyVisual: img('hero-chess.jpg'),
  registerPoster: img('poster-register.jpg'),
  recapPoster: img('video-poster.jpg'),
  stats: [
    { value: '325.000+', label: 'lượt xem' },
    { value: '4.300+', label: 'lượt tương tác' },
    { value: '350+', label: 'thí sinh đăng ký tham gia' },
    { value: '200+', label: 'khán giả cổ vũ đêm chung kết' },
  ],
  photos: [
    { image: img('final-hall.jpg'), caption: 'Toàn thể chung kết HBAAC 2026' },
    { image: img('g-pitch-timer.jpg'), caption: 'Các đội pitching trước hội đồng' },
    { image: img('g-judges.jpg'), caption: 'Hội đồng giám khảo chung kết' },
    { image: img('g-champion-stage.jpg'), caption: 'Đội LGPT nhận giải quán quân' },
  ],
  organizers: [
    { image: img('org-hbac.jpg'), caption: 'HBAC, CLB Phân tích Kinh doanh Bách khoa' },
    { image: img('org-sem.jpg'), caption: 'Trường Kinh tế, Đại học Bách khoa Hà Nội' },
  ],
  patrons: [logo('tomorrow-marketers', 'Tomorrow Marketers'), logo('fss', 'FSS (Financial Software Solutions)')],
  sponsorTiers: [
    { tier: 'Kim cương & Bảo trợ chuyên môn', logos: [logo('tomorrow-marketers', 'Tomorrow Marketers')] },
    { tier: 'Vàng', logos: [logo('navigos', 'Navigos Group'), logo('upzi', 'Upzi'), logo('toeic-doc', 'TOEIC DOC'), logo('lead-consulting', 'Lead Consulting')] },
    { tier: 'Bạc', logos: [logo('iconnex', 'iConnex'), logo('izone', 'IZONE IELTS Chiến Lược')] },
    { tier: 'Đồng hành', logos: [logo('eduwing', 'Eduwing Global'), logo('st-lighthouse', 'ST Lighthouse'), logo('prep', 'PREP')] },
    { tier: 'Bảo trợ chuyên môn', logos: [logo('fss', 'FSS (Financial Software Solutions)')] },
    { tier: 'Bảo trợ nền tảng', logos: [logo('base-vn', 'Base.vn'), logo('quickom', 'Quickom')] },
    {
      tier: 'Bảo trợ truyền thông',
      logos: [
        logo('ybox', 'YBOX.VN'),
        logo('advertising-vn', 'Advertising Vietnam'),
        logo('dol', 'DOL English'),
        logo('edu2review', 'Edu2Review'),
        logo('quickom', 'Quickom'),
        logo('st-lighthouse', 'ST Lighthouse'),
      ],
    },
  ],
  judges: [
    { image: img('judge-trang.jpg'), name: 'TS. Hà Thị Thư Trang', title: 'Giám đốc Chương trình đào tạo Phân tích Kinh doanh, Trường Kinh tế, ĐHBK Hà Nội' },
    { image: img('judge-hoang.jpg'), name: 'Vũ Minh Hoàng', title: 'Chuyên gia Khoa học dữ liệu và Trí tuệ nhân tạo tại Viettel' },
    { image: img('judge-quang.jpg'), name: 'ThS. Phạm Minh Quang', title: 'Founder và CEO Tomorrow Marketers Academy' },
    { image: img('judge-kien.jpg'), name: 'Ngô Đoàn Kiên', title: 'Risk Data Scientist tại VPBank, Đại sứ Women in Data Science (WiDS) tại Việt Nam' },
  ],
  training: {
    image: img('training.jpg'),
    title: 'Forecasting 101 cùng TS. Nguyễn Trường Giang',
    body: 'Buổi training online cho các đội trước Data Modeling Hackathon, do tiến sĩ chuyên ngành Computational & Quantum Modeling tại NUS dẫn dắt.',
  },
  finalists: [
    { image: img('team-lgpt.jpg'), team: 'LGPT', award: 'Quán quân', schools: 'ĐH Bách khoa Hà Nội' },
    { image: img('team-dealight.jpg'), team: 'DEALIGHT', award: 'Á quân', schools: 'ĐH Ngoại thương, ĐHBK Hà Nội' },
    { image: img('team-meomeo.jpg'), team: 'MEOMEO', award: 'Quý quân', schools: 'ĐH Bách khoa Hà Nội' },
    { image: img('team-tncn.jpg'), team: 'Tiên Nữ Công Nghệ', award: 'Khuyến khích · Được yêu thích nhất', schools: 'UEL, FTU2, ĐH KHTN TP.HCM' },
    { image: img('team-foty.jpg'), team: 'FOTY', award: 'Khuyến khích', schools: 'ĐH Bách khoa Hà Nội' },
  ],
  moments: [
    { image: img('final-hall.jpg'), caption: 'Khép lại mùa đầu tiên', note: 'Thí sinh, giám khảo và Ban tổ chức sau lễ trao giải' },
    { image: img('g-champion-cheque.jpg'), caption: 'Đội LGPT nhận giải quán quân' },
    { image: img('g-peoples-choice.jpg'), caption: 'Đội Tiên Nữ Công Nghệ với giải thưởng' },
    { image: img('g-pitch-timer.jpg'), caption: 'Một đội thuyết trình, đồng hồ đếm giờ trên màn hình' },
    { image: img('g-judge-q.jpg'), caption: 'Giám khảo đặt câu hỏi cho đội thi' },
    { image: img('g-diamond.jpg'), caption: 'Đại diện nhà tài trợ kim cương Tomorrow Marketers phát biểu' },
  ],
  contact: {
    mailbox: 'hustbusinessanalyticsclub.hbac@gmail.com',
    fanpageUrl: 'https://www.facebook.com/hbac.bkhn',
    location: 'C9-410, Đại học Bách khoa Hà Nội',
  },
};

/** The final night is the season's last milestone; the copy stops at the day before. */
const FINAL = { title: 'Chung kết', at: '2026-05-29T18:00', detail: 'Hội trường B1, ĐHBK Hà Nội' };

async function base() {
  if (name === 'production') {
    const [row] = sql("SELECT data FROM site_content WHERE section = 'competition'");
    if (!row) throw new Error('Production chưa có mục competition.');
    return JSON.parse(row.data);
  }
  const res = await fetch('https://hbac.io.vn/api/public/site-content');
  if (!res.ok) throw new Error(`Không đọc được nội dung production (${res.status}).`);
  const body = await res.json();
  return (body.data ?? body).competition;
}

// --- Run -----------------------------------------------------------------------

const dir = mkdtempSync(join(tmpdir(), 'hbac-seed-'));
try {
  console.log(`1/3 Ảnh lên ${target.bucket}`);
  const [owner] = sql('SELECT id FROM members ORDER BY id LIMIT 1');
  if (!owner) throw new Error('Không có thành viên nào để ghi là người tải ảnh.');
  const listed = new Set(sql('SELECT key FROM media').map((r) => r.key));
  for (const [file, { key, ext, size }] of keys) {
    if (listed.has(key)) continue;
    wrangler(['r2', 'object', 'put', `${target.bucket}/${key}`, '--file', join(ASSETS, file), '--content-type', MIME[ext], '--cache-control', 'public, max-age=31536000, immutable', ...target.flags]);
    sql(
      `INSERT INTO media (key, content_type, size, original_name, uploaded_by) VALUES (${q(key)}, ${q(MIME[ext])}, ${size}, ${q(file.replace(/^logos\//, ''))}, ${Number(owner.id)}) ON CONFLICT (key) DO NOTHING`,
    );
    process.stdout.write('.');
  }
  console.log(` ${keys.size} ảnh`);

  console.log('2/3 Nội dung trang HBAAC');
  const current = await base();
  const timeline = [...current.timeline.filter((t) => t.at !== FINAL.at), FINAL];
  const data = { ...current, timeline, ...extras };
  const file = join(dir, 'competition.sql');
  writeFileSync(
    file,
    `INSERT INTO site_content (section, data, updated_by, updated_at) VALUES ('competition', ${q(JSON.stringify(data))}, ${Number(owner.id)}, datetime('now', '+7 hours'))
     ON CONFLICT(section) DO UPDATE SET data = excluded.data, updated_by = excluded.updated_by, updated_at = excluded.updated_at;`,
  );
  wrangler(['d1', 'execute', target.db, ...target.flags, '--file', file]);

  console.log(`3/3 Đọc lại ${target.page}/api/public/site-content`);
  const back = await (await fetch(`${target.page}/api/public/site-content`, { headers: { 'Cache-Control': 'no-cache' } }).catch(() => null))?.json().catch(() => null);
  const got = (back?.data ?? back)?.competition;
  if (!got) console.log('  (không đọc được trang, kiểm tra lại khi server chạy; trang công khai được cache 60 giây)');
  else if (got.keyVisual !== extras.keyVisual) console.log('  CHƯA thấy nội dung mới: có thể còn trong cache 60 giây, hoặc server từ chối khi đọc. Thử lại sau 1 phút.');
  else console.log(`  OK: ${got.judges.length} giám khảo, ${got.sponsorTiers.length} hạng tài trợ, ${got.moments.length} khoảnh khắc.`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
