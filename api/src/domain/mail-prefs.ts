import { mailOff, type MailGroup, type Me } from '@hbac/contract';
import type { Env } from '../env';

/**
 * What a member turns off of the club's mail (Plan CL 3, Cài đặt → Thông báo): whole groups (money, tasks, roles,
 * club). Their own only; the notification itself still reaches the bell.
 */
export async function getMyMailPrefs(env: Env, me: Me): Promise<{ off: MailGroup[] }> {
  const row = await env.DB.prepare('SELECT mail_off FROM members WHERE id = ?').bind(Number(me.memberId)).first<{ mail_off: string }>();
  return { off: mailOff(row?.mail_off) };
}

export async function setMyMailPrefs(env: Env, me: Me, off: unknown): Promise<{ off: MailGroup[] }> {
  const clean = mailOff(Array.isArray(off) ? off.map(String).join(',') : '');
  await env.DB.prepare('UPDATE members SET mail_off = ? WHERE id = ?').bind(clean.join(','), Number(me.memberId)).run();
  return { off: clean };
}
