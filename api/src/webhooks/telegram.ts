import { telegramBase } from './safety';
import { cut, type ChannelConfig, type Prepared, type WebhookEnv, type WebhookMessage } from './types';

/** Telegram's HTML mode needs only these three escaped. */
export const escapeTelegramHtml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function buildTelegram(env: WebhookEnv, cfg: ChannelConfig, msg: WebhookMessage): Prepared {
  const text = `<b>${escapeTelegramHtml(cut(msg.title, 300))}</b>${msg.body ? `\n${escapeTelegramHtml(cut(msg.body, 3000))}` : ''}`;
  return {
    url: `${telegramBase(env)}/bot${cfg.secret}/sendMessage`,
    init: {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: cfg.target.chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
        ...(cfg.target.threadId ? { message_thread_id: Number(cfg.target.threadId) } : {}),
        reply_markup: { inline_keyboard: [[{ text: 'Mở trên HBAC', url: msg.url }]] },
      }),
    },
  };
}

/**
 * What a refusal from Telegram asks the administrator to do (Plan DX 6), or null when there is nothing more to say
 * than the general words. Only the words change: what the queue does with the answer is `classify`'s. Fixed sentences
 * and a chat id, so nothing of the token comes through.
 */
export function telegramProblem(status: number, bodyText: string): string | null {
  let answer: { description?: unknown; parameters?: { migrate_to_chat_id?: unknown } | null } = {};
  try {
    answer = JSON.parse(bodyText) as typeof answer;
  } catch {
    // Not JSON: only the status says anything.
  }
  const moved = Number(answer?.parameters?.migrate_to_chat_id);
  if (Number.isSafeInteger(moved) && moved !== 0) return `Nhóm đã chuyển thành supergroup nên có Chat ID mới: ${moved}. Sửa kênh và nhập Chat ID này.`;
  if (status === 409) return 'Bot đang bật webhook ở nơi khác nên không tìm được nhóm. Tắt webhook đó hoặc dùng bot khác, hoặc tự nhập Chat ID.';
  if (status === 400 && /chat not found/i.test(String(answer?.description ?? bodyText))) {
    return 'Telegram không tìm thấy chat này. Kiểm tra Chat ID, thêm bot vào nhóm (kênh thì cho bot làm quản trị viên) rồi thử lại.';
  }
  return null;
}

export interface TelegramChatFound {
  chatId: string;
  title: string;
  type: string;
  threadIds: string[];
}

interface Update {
  message?: Chat;
  channel_post?: Chat;
  my_chat_member?: { chat?: ChatInfo };
}
interface ChatInfo {
  id?: number;
  title?: string;
  username?: string;
  first_name?: string;
  type?: string;
}
interface Chat {
  chat?: ChatInfo;
  message_thread_id?: number;
  is_topic_message?: boolean;
}

/** The groups and channels that wrote to the bot lately, from the answer of getUpdates. Pure. */
export function chatsFromUpdates(result: unknown): TelegramChatFound[] {
  const found = new Map<string, TelegramChatFound>();
  const list = Array.isArray(result) ? (result as Update[]) : [];
  for (const u of list) {
    const m = u.message ?? u.channel_post;
    const chat = m?.chat ?? u.my_chat_member?.chat;
    if (!chat || typeof chat.id !== 'number') continue;
    const id = String(chat.id);
    const entry = found.get(id) ?? { chatId: id, title: chat.title || chat.username || chat.first_name || id, type: chat.type ?? 'private', threadIds: [] };
    if (m?.is_topic_message && typeof m.message_thread_id === 'number' && !entry.threadIds.includes(String(m.message_thread_id))) entry.threadIds.push(String(m.message_thread_id));
    found.set(id, entry);
  }
  // Groups and channels first: a private chat with the bot is not where a club channel posts.
  return [...found.values()].sort((a, b) => Number(a.type === 'private') - Number(b.type === 'private'));
}
