// Plain words out of web pages, mail and feeds.
const NAMED: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', naira: '₦', pound: '£', euro: '€' };
const undo = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => { if (e[0] !== '#') return NAMED[e.toLowerCase()] ?? all; const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return String.fromCodePoint(n); } catch { return ''; } });
const tidy = (s: string) => s.replace(/[\u00ad\u034f\u200b-\u200d\ufeff]/g, '').replace(/[ \t\r\f\v]+/g, ' ');
export const plain = (s: unknown) => tidy(undo(String(s ?? ''))).replace(/\s+/g, ' ').trim();
export const textOf = (html: string) => tidy(undo(html.replace(/<(style|script|head|title)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d|table)>/gi, '\n').replace(/<[^>]+>/g, ' '))).replace(/ *\n\s*/g, '\n').trim();
