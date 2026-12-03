/*
 * What to do in the other app, and what to know, for each provider (Plan DX). Written from what HBAC's adapters really
 * do (api/src/webhooks) and after Kaneo's integration guides (https://github.com/usekaneo/kaneo), MIT License,
 * Copyright (c) 2024 Andrej Acevski; the licence text is in THIRD_PARTY_NOTICES.md.
 */
import { CLUB_WEBHOOK_KINDS, WEBHOOK_KINDS, type WebhookKindGroup, type WebhookProvider } from '@hbac/contract';
import type { ReactNode } from 'react';
import { HEADERS_SAMPLE, PAYLOAD_SAMPLE, VERIFY_SAMPLE } from './connect-samples';
import { Snippet } from './ConnectSteps';

const LIST = 'list-disc space-y-1 break-words pl-4 text-[13px] font-normal leading-5 text-slate-600 dark:text-slate-300';
const LINK = 'font-semibold text-brand-700 underline dark:text-brand-300';
const outside = (href: string, text: string) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className={LINK}>{text}</a>
);

export interface ProviderGuide {
  /** The step done in the other app. */
  appTitle: string;
  app: ReactNode;
  /** The step that pastes here what the other app gave. */
  fieldsTitle: string;
  /** Telegram only: the bot joins the group, then the group is picked. */
  group?: { title: string; body: ReactNode };
  /** What to know about this provider. */
  notes: ReactNode;
  /** How to change the secret, and what to remove at the other end when leaving. */
  rotate: string;
  leave: string;
}

export const GUIDES: Record<WebhookProvider, ProviderGuide> = {
  discord: {
    appTitle: 'Tạo webhook trong Discord',
    app: (
      <ul className={LIST}>
        <li>Mở kênh sẽ nhận tin, bấm bánh răng để vào Cài đặt kênh (Edit Channel). Bạn cần quyền quản lý webhook.</li>
        <li>Chọn Tích hợp (Integrations), Webhooks, rồi New Webhook.</li>
        <li>Bấm Copy Webhook URL. Địa chỉ có dạng https://discord.com/api/webhooks/số/mã.</li>
      </ul>
    ),
    fieldsTitle: 'Dán URL webhook',
    notes: (
      <ul className={LIST}>
        <li>Muốn gửi vào một thread: bật Developer Mode (User Settings, Advanced), bấm chuột phải vào thread, chọn Copy Thread ID rồi dán vào ô mã thread. Thread phải thuộc đúng kênh của webhook.</li>
        <li>Kênh dạng forum bắt buộc có mã thread của một bài đã có.</li>
        <li>Tin gửi vào Discord không nhắc (mention) ai, kể cả khi nội dung có @everyone.</li>
      </ul>
    ),
    rotate: 'Xoá webhook cũ trong Discord, tạo webhook mới, rồi Sửa kênh và dán URL mới.',
    leave: 'Xoá cả webhook trong Cài đặt kênh của Discord.',
  },
  telegram: {
    appTitle: 'Tạo bot với @BotFather',
    app: (
      <>
        <ul className={LIST}>
          <li>Mở {outside('https://t.me/BotFather', '@BotFather')} trong Telegram.</li>
          <li>Gửi lệnh dưới đây, đặt tên cho bot, rồi chép token BotFather trả về (dạng 123456789:AA…).</li>
        </ul>
        <Snippet label="Lệnh tạo bot" value="/newbot" />
      </>
    ),
    fieldsTitle: 'Dán token của bot',
    group: {
      title: 'Thêm bot vào nhóm rồi chọn nhóm',
      body: (
        <>
          <ul className={LIST}>
            <li>Thêm bot vào nhóm. Với kênh Telegram, thêm bot làm quản trị viên của kênh và cho quyền đăng bài.</li>
            <li>Trong nhóm, gửi lệnh dưới đây, thay tên_bot bằng tên của bot, rồi bấm Tìm nhóm.</li>
          </ul>
          <Snippet label="Lệnh gửi trong nhóm" value="/start@tên_bot" />
        </>
      ),
    },
    notes: (
      <ul className={LIST}>
        <li>Bot không đọc tin nhắn thường trong nhóm (privacy mode), và Telegram chỉ giữ tin gửi tới bot trong 24 giờ. Tìm nhóm không thấy thì gửi lại lệnh /start@tên_bot rồi tìm lại.</li>
        <li>Nhóm có chủ đề (topics): gửi lệnh ngay trong chủ đề muốn nhận tin, Tìm nhóm điền sẵn mã chủ đề, hãy Gửi thử để chắc tin vào đúng chủ đề.</li>
        <li>Cũng có thể tự nhập Chat ID (nhóm thường bắt đầu bằng dấu trừ) hoặc @tên-kênh của kênh công khai.</li>
        <li>Nhóm được nâng thành supergroup sẽ đổi Chat ID. Gửi thử sẽ cho biết Chat ID mới.</li>
      </ul>
    ),
    rotate: 'Gửi /revoke cho @BotFather để lấy token mới, rồi Sửa kênh và dán token mới.',
    leave: 'Gỡ bot khỏi nhóm, và xoá bot bằng /deletebot nếu không dùng nữa.',
  },
  ntfy: {
    appTitle: 'Đăng ký topic trên app ntfy',
    app: (
      <ul className={LIST}>
        <li>Cài app ntfy trên điện thoại, hoặc mở {outside('https://ntfy.sh/app', 'ntfy.sh trên web')}.</li>
        <li>Đăng ký (subscribe) một topic với tên khó đoán. Ai cần nhận tin thì đăng ký đúng topic đó.</li>
      </ul>
    ),
    fieldsTitle: 'Nhập máy chủ và topic',
    notes: (
      <ul className={LIST}>
        <li>Ô máy chủ chỉ gồm tên miền, ví dụ https://ntfy.sh, không kèm topic. Topic nhập ở ô riêng.</li>
        <li>Topic trên ntfy.sh không có token là công khai: ai biết tên topic đều đọc được và gửi được tin vào đó.</li>
        <li>Máy chủ yêu cầu đăng nhập thì tạo access token có quyền gửi vào topic rồi dán vào ô token.</li>
        <li>Đổi địa chỉ máy chủ thì token đã lưu không được dùng lại: nhập token của máy chủ mới nếu cần.</li>
      </ul>
    ),
    rotate: 'Tạo access token mới trên máy chủ ntfy, Sửa kênh và dán token mới, rồi xoá token cũ.',
    leave: 'Xoá token trên máy chủ ntfy nếu đã tạo riêng cho CLB.',
  },
  generic: {
    appTitle: 'Chuẩn bị địa chỉ nhận',
    app: (
      <ul className={LIST}>
        <li>Dựng một địa chỉ https công khai nhận yêu cầu POST với nội dung JSON, trả mã 2xx trong 5 giây và không chuyển hướng.</li>
        <li>Nên đặt một khoá ký ngẫu nhiên, đủ dài, để bên nhận biết yêu cầu đúng là của CLB.</li>
        <li>Mẫu nội dung, các header và mã kiểm chữ ký nằm ở phần ghi chú.</li>
      </ul>
    ),
    fieldsTitle: 'Dán địa chỉ và khoá ký',
    notes: (
      <>
        <Snippet label="Mẫu nội dung gửi đi" value={PAYLOAD_SAMPLE} />
        <ul className={LIST}>
          <li>kind là loại thông báo ({WEBHOOK_KINDS.join(', ')}), tin thử là TEST. body để trống với việc chờ xử lý.</li>
          <li>id giữ nguyên khi gửi lại, dùng để bỏ qua tin trùng.</li>
        </ul>
        <Snippet label="Header của yêu cầu" value={HEADERS_SAMPLE} />
        <ul className={LIST}>
          <li>Chữ ký chỉ có khi kênh có khoá ký: HMAC-SHA256 dạng hex của chuỗi gồm x-hbac-timestamp, một dấu chấm, rồi nguyên văn nội dung nhận được.</li>
          <li>x-hbac-timestamp tính bằng giây. Từ chối yêu cầu cũ hơn vài phút để tránh bị gửi lại.</li>
        </ul>
        <Snippet label="Mã kiểm chữ ký (Node.js)" value={VERIFY_SAMPLE} />
        <ul className={LIST}>
          <li>Lỗi 5xx hoặc quá 5 giây thì gửi lại sau 1, 5 và 15 phút. Mã 429 thì chờ theo Retry-After.</li>
          <li>Mã 401, 403, 404 hoặc 410 làm kênh tự tắt. Mã 400 năm lần liền cũng vậy.</li>
        </ul>
      </>
    ),
    rotate: 'Cho bên nhận chấp nhận khoá mới, rồi Sửa kênh và dán khoá mới.',
    leave: 'Gỡ địa chỉ nhận và khoá ký ở bên nhận.',
  },
};

const SECRET_WARNING: Record<WebhookProvider, string> = {
  discord: 'URL webhook giống như mật khẩu: ai có URL đều đăng được vào kênh. Không gửi URL vào nhóm chat hay ảnh chụp màn hình.',
  telegram: 'Token bot giống như mật khẩu: ai có token đều điều khiển được bot. Không gửi token vào nhóm chat hay ảnh chụp màn hình.',
  ntfy: 'Token và tên topic giống như mật khẩu. Không gửi chúng vào nơi người ngoài đọc được.',
  generic: 'Khoá ký giống như mật khẩu: ai có khoá đều giả được yêu cầu của CLB. Không gửi khoá vào nhóm chat hay kho mã.',
};

/** A label taken into a sentence: only its first letter goes low, so CLB and URL stay as written. */
const inSentence = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

const labelsOf = (group: WebhookKindGroup): string => WEBHOOK_KINDS.filter((k) => CLUB_WEBHOOK_KINDS[k].group === group).map((k) => inSentence(CLUB_WEBHOOK_KINDS[k].label)).join(', ');

/** The provider's own notes, then what holds for every channel: the secret, what leaves, changing the key, leaving. */
export function GuideNotes({ provider }: { provider: WebhookProvider }) {
  const guide = GUIDES[provider];
  return (
    <div className="space-y-3" data-testid="connect-notes">
      <p className="rounded-xl bg-amber-50 px-3 py-2 text-[13px] leading-5 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">{SECRET_WARNING[provider]}</p>
      {guide.notes}
      <ul className={LIST}>
        <li>Tin CLB chỉ ra kênh khi gửi cho cả CLB: {labelsOf('news')}.</li>
        <li>Việc chờ xử lý chỉ có tiêu đề và liên kết: {labelsOf('work')}.</li>
        <li>Đổi khoá: {guide.rotate} Để trống ô khi sửa thì giữ mã đã lưu.</li>
        <li>Ngắt kết nối: tắt công tắc của kênh để tạm dừng, hoặc chọn Xoá trong thao tác của kênh. {guide.leave}</li>
      </ul>
    </div>
  );
}

/** The whole guide folded away, for a provider that already has a channel. */
export function FoldedGuide({ provider }: { provider: WebhookProvider }) {
  const guide = GUIDES[provider];
  const title = 'text-sm font-bold text-slate-900 dark:text-slate-100';
  return (
    <details className="rounded-2xl border border-slate-200 bg-white dark:border-navy-700 dark:bg-navy-800" data-testid="connect-guide">
      <summary className={`min-h-11 cursor-pointer rounded-2xl px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 sm:px-6 dark:focus-visible:ring-brand-400 ${title}`}>
        Cách kết nối
      </summary>
      <div className="space-y-4 border-t border-slate-100 px-4 py-4 sm:px-6 dark:border-navy-700">
        <ol className={`list-decimal space-y-3 pl-5 ${title}`}>
          <li>
            <h4 className="mb-2">{guide.appTitle}</h4>
            <div className="space-y-2">{guide.app}</div>
          </li>
          {guide.group && (
            <li>
              <h4 className="mb-2">{guide.group.title}</h4>
              <div className="space-y-2">{guide.group.body}</div>
            </li>
          )}
          <li>
            <h4>Bấm Thêm kênh, {inSentence(guide.fieldsTitle)}, chọn loại tin rồi Gửi thử.</h4>
          </li>
        </ol>
        <GuideNotes provider={provider} />
      </div>
    </details>
  );
}
