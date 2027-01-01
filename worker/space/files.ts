// A space's files: pictures, recordings, clips and documents. Each is named by what is inside it, so the same file is kept once.
const PART = 1_000_000, MOST = 20_000_000, SAFE = /^(image\/(png|jpeg|webp|gif)|audio\/[\w.+-]+|video\/[\w.+-]+|text\/(plain|csv|markdown)|application\/(pdf|json|zip|rtf|msword|octet-stream|vnd\.(openxmlformats-officedocument|ms-|oasis\.opendocument)[\w.+-]+))$/;

export class Files {
  constructor(private store: DurableObjectStorage) {
    store.sql.exec('CREATE TABLE IF NOT EXISTS files (name TEXT NOT NULL, part INTEGER NOT NULL, type TEXT NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY (name, part))');
  }
  static async nameOf(b: ArrayBuffer): Promise<string> { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)), x => x.toString(16).padStart(2, '0')).join(''); }
  async put(name: string, type: string, b: ArrayBuffer): Promise<string | null> {
    if (!SAFE.test(type)) return 'That kind of file can’t be kept yet.'; if (b.byteLength > MOST) return 'Files can be up to 20 MB for now.';
    if (await Files.nameOf(b) !== name) return 'The file changed on the way. Try again.';
    this.store.transactionSync(() => { for (let i = 0; i * PART < b.byteLength || i === 0; i++) this.store.sql.exec('INSERT OR IGNORE INTO files VALUES (?,?,?,?)', name, i, type, b.slice(i * PART, (i + 1) * PART)); });
    return null;
  }
  get(name: string): Response {
    const parts = this.store.sql.exec<{ type: string; bytes: ArrayBuffer }>('SELECT type, bytes FROM files WHERE name=? ORDER BY part', name).toArray();
    if (!parts.length) return Response.json({ no: 'There is nothing there.' }, { status: 404 });
    return new Response(new Blob(parts.map(p => p.bytes)), { headers: { 'content-type': parts[0]!.type, 'cache-control': 'private, max-age=31536000, immutable', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" } });
  }
}
