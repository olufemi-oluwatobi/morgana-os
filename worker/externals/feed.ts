// News feeds (RSS and Atom). The account's id is the feed's address. No sign-in, no Composio.
import { ExternalError, type Arrival, type External } from './external';
import { plain, textOf } from './html';

const tag = (x: string, n: string) => { const m = new RegExp(`<${n}\\b[^>]*>([\\s\\S]*?)</${n}>`, 'i').exec(x)?.[1] ?? ''; return m.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim(); };
const attr = (x: string, n: string, a: string) => plain(new RegExp(`<${n}\\b[^>]*\\b${a}\\s*=\\s*["']([^"']+)["']`, 'i').exec(x)?.[1]);
const web = (u: string, from: string) => { try { const x = new URL(u, from); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };

export function readFeed(xml: string, address: string): { title: string; things: Arrival[] } {
  const parts = xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) ?? [], head = xml.split(/<(?:item|entry)\b/i)[0]!, title = plain(textOf(tag(head, 'title'))) || new URL(address).hostname;
  if (!parts.length && !/<(rss|feed|rdf)/i.test(xml.slice(0, 1000))) throw new ExternalError('That address is not a feed.', true);
  return { title, things: parts.slice(0, 50).map(x => {
    const link = web(plain(tag(x, 'link')) || attr(x, 'link', 'href'), address), when = Date.parse(plain(tag(x, 'pubDate') || tag(x, 'published') || tag(x, 'updated') || tag(x, 'dc:date'))) || 0;
    const picture = web(attr(x, 'media:content', 'url') || attr(x, 'media:thumbnail', 'url') || (/type=["']image/i.test(x) ? attr(x, 'enclosure', 'url') : ''), address);
    return { kind: 'news', source: plain(tag(x, 'guid') || tag(x, 'id')) || link, f: { title: plain(textOf(undoTwice(tag(x, 'title')))) || 'Untitled', from: title, text: textOf(undoTwice(tag(x, 'description') || tag(x, 'summary') || tag(x, 'content'))).slice(0, 1200), ...(link && { link }), ...(when && { when }), ...(picture && { picture }) } };
  }).filter(t => t.source) };
}
/** Feeds often carry a page as escaped text: &lt;p&gt; is a paragraph, not words. */
const undoTwice = (s: string) => /&lt;\/?[a-z]/i.test(s) ? s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&') : s;

export const feed: External = {
  id: 'feed', name: 'News feed', every: { told: 60, untold: 60 },
  async read(a) {
    const r = await fetch(a.id, { headers: { accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml', ...(a.mark && { 'if-none-match': a.mark }) }, signal: AbortSignal.timeout(15_000) });
    if (r.status === 304) return { things: [], mark: a.mark };
    if (!r.ok) throw new ExternalError(`The feed answered ${r.status}.`, r.status === 404 || r.status === 410);
    const xml = await r.text(); if (xml.length > 5_000_000) throw new ExternalError('That feed is too big.', true);
    return { things: readFeed(xml, a.id).things, mark: r.headers.get('etag') ?? '' };
  },
  async label(a) { return readFeed(await (await fetch(a.id, { signal: AbortSignal.timeout(15_000) })).text(), a.id).title; },
};
