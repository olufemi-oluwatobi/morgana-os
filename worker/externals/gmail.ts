// Gmail. Reads mail into items. Composio's fields vary between versions, so its own names are tried first, then Gmail's.
import type { Arrival, External } from './external';
import { textOf, plain } from './html';

const b64 = (s: string) => { try { return new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))); } catch { return ''; } };
const header = (m: any, n: string): string => (m.payload?.headers ?? []).find((h: any) => String(h.name).toLowerCase() === n)?.value ?? '';
export function sender(s: string): { from: string; address: string } {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(s);
  if (m) return { from: plain(m[1]!) || m[2]!.split('@')[0]!, address: m[2]!.toLowerCase() };
  return s.includes('@') ? { from: s.split('@')[0]!, address: s.trim().toLowerCase() } : { from: plain(s) || 'Someone', address: '' };
}
interface Parts { text: string; html: string; files: string[] }
function walk(p: any, a: Parts): Parts {
  if (!p) return a;
  if (p.filename) a.files.push(p.filename); else if (p.mimeType === 'text/plain') a.text += b64(p.body?.data ?? ''); else if (p.mimeType === 'text/html') a.html += b64(p.body?.data ?? '');
  for (const x of p.parts ?? []) walk(x, a);
  return a;
}
export function mail(m: any): Arrival | null {
  const id = m?.messageId ?? m?.message_id ?? m?.id; if (!id) return null;
  const p = walk(m.payload, { text: '', html: '', files: [] }), said = String(m.messageText ?? m.message_text ?? '');
  const text = p.text.trim() || (p.html ? textOf(p.html) : /<[a-z]/i.test(said) ? textOf(said) : said) || m.preview?.body || m.snippet || '';
  const when = Number(m.internalDate) || Date.parse(m.messageTimestamp ?? m.message_timestamp ?? header(m, 'date')) || 0;
  const files = [...new Set([...p.files, ...(m.attachmentList ?? m.attachment_list ?? []).map((f: any) => f.filename).filter(Boolean)])];
  return { kind: 'mail', source: String(id), f: {
    title: plain(m.subject ?? m.preview?.subject ?? header(m, 'subject')) || 'No subject', ...sender(String(m.sender ?? m.from ?? header(m, 'from'))),
    text: text.replace(/https?:\/\/\S{60,}/g, '[link]').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim().slice(0, 4000), ...(when && { when }), ...(files.length && { files }) } };
}
const sent = (m: any) => { const l: string[] = m.labelIds ?? m.label_ids ?? []; return l.includes('DRAFT') || (l.includes('SENT') && !l.includes('INBOX')); };

export const gmail: External = {
  id: 'gmail', name: 'Gmail', toolkit: 'gmail',
  news: { slug: 'GMAIL_NEW_GMAIL_MESSAGE', config: { labelIds: 'INBOX' }, read: d => { const x = sent(d) ? null : mail(d); return x ? [x] : []; } },
  every: { told: 6 * 60, untold: 30 },
  async read(a, c) {
    const since = Number(a.mark) || 0;
    // two minutes of overlap: a mail seen twice changes nothing, a mail missed is lost
    const d = await c.use('GMAIL_FETCH_EMAILS', a.id, a.user, { max_results: 50, include_payload: true, verbose: true, query: '-in:sent -in:drafts -in:chats' + (since ? ` after:${Math.floor(since / 1000) - 120}` : '') });
    const things = (d?.messages ?? d?.emails ?? []).filter((m: any) => !sent(m)).map(mail).filter(Boolean) as Arrival[];
    return { things, mark: String(things.reduce((n, t) => Math.max(n, Number(t.f.when) || 0), since)) };
  },
  async label(a, c) { const d = await c.use('GMAIL_GET_PROFILE', a.id, a.user, {}); return d?.emailAddress ?? d?.email_address ?? ''; },
};
