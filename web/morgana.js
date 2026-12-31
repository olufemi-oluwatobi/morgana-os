// The host's side of the kernel. It gives the kernel the time, keeps every step it returns, and passes news on.
const enc = new TextEncoder(), dec = new TextDecoder();

export class No extends Error {}   // the kernel said no, in words fit to show

export class Kernel {
  #x; #module; #ears = new Map(); #busy = false; #queue = [];
  /** `keep(space, step)` is called with every step, before anyone hears of it. `now` gives the time. */
  constructor(module, { device = 'a', keep = () => {}, now = Date.now } = {}) { this.#module = module; this.device = device; this.keep = keep; this.now = now; this.restart(); }
  static async start(wasm, options) { return new Kernel(wasm instanceof WebAssembly.Module ? wasm : await WebAssembly.compile(wasm), options); }

  /** A fresh kernel with nothing in it. Load the logs again and it is where it was. */
  restart() { this.#x = new WebAssembly.Instance(this.#module, {}).exports; this.raw({ do: 'device', name: this.device }); }

  #send(call, text, page = 0) {
    const b = enc.encode(text), x = this.#x, p = x.alloc(b.length);
    new Uint8Array(x.memory.buffer, p, b.length).set(b);
    const r = BigInt.asUintN(64, x[call](p, b.length, page)), at = Number(r >> 32n), n = Number(r & 0xffffffffn);
    const out = dec.decode(new Uint8Array(x.memory.buffer, at, n));
    x.free(at, n);
    return out;
  }
  raw(ask) {
    const out = JSON.parse(this.#send('call', JSON.stringify(ask)));
    if ('no' in out) throw new No(out.no);
    return out.ok;
  }
  #write(ask) {
    const out = this.raw({ at: this.now(), ...ask });
    if (out.step) { this.keep(ask.space, out.step); this.#hear(ask.space, out.tell); this.#pass(); }
    return out;
  }
  #hear(space, tell) { for (const [who, ids] of Object.entries(tell)) this.#queue.push([space, who, ids]); }
  // news goes out one at a time, after the step is finished, so a listener that changes something waits its turn
  #pass() {
    if (this.#busy) return; this.#busy = true;
    try { for (let n = 0; this.#queue.length; n++) {
      if (n > 1000) { this.#queue = []; throw new Error('Two programs kept answering each other, so they were stopped.'); }
      const [space, who, ids] = this.#queue.shift(); this.#ears.get(space + '\n' + who)?.(ids);
    } } finally { this.#busy = false; }
  }

  get memory() { return this.#x.memory.buffer.byteLength; }
  open(who, space, name) { return this.#write({ as: who, do: 'open', space, name }); }
  /** One of the calls, written out: { as, space, do, ... }. For a host passing on what someone asked. */
  ask(ask) { return this.#write(ask); }
  #text(ask) { const out = JSON.parse(this.#send('call', ask)); if ('no' in out) throw new No(out.no); return out.ok; }
  /** Puts a space back: the pages `save` gave, if any, and the steps since. What is there now stays if they don't fit. */
  load(space, log = [], pages = []) {
    const id = JSON.stringify(space), [head, ...rest] = pages;
    if (!head) return this.#text(`{"do":"load","space":${id},"log":${JSON.stringify(log)}}`);
    this.#text(`{"do":"load","space":${id},"saved":${head}}`);
    for (const p of rest) this.#text(`{"do":"refill","space":${id},"items":${p}}`);
    for (let i = 0; i < log.length; i += 200) this.raw({ do: 'follow', space, log: log.slice(i, i + 200) });
    return true;
  }
  /** Steps that happened somewhere else, in order. */
  follow(space, log) { for (const t of this.raw({ do: 'follow', space, log }).tell) this.#hear(space, t); this.#pass(); }
  /** The whole of a space, as pages of text. */
  *save(space) { for (let i = 0, p; (p = this.#send('save', space, i)); i++) yield p; }
  close(space) { return this.raw({ do: 'close', space }); }
  /** Someone (a person or a program) in one space. Everything they do goes through this. */
  as(who, space) {
    const w = (d, more) => this.#write({ as: who, space, do: d, ...more }), r = (d, more) => this.raw({ as: who, space, do: d, ...more });
    return {
      put: (kind, f, source, id) => w('put', { kind, f, source, id }), pour: (kind, items) => w('pour', { kind, items }), change: (...edits) => w('change', { edits: edits.map(([id, set]) => ({ id, set })) }), bin: (...ids) => w('bin', { ids }),
      find: (q = {}) => r('find', typeof q === 'string' ? { words: q } : q), get: id => r('find', { id })[0] ?? null,
      watch: (kinds, hear) => { r('watch', { kinds: [].concat(kinds) }); this.#ears.set(space + '\n' + who, hear); },
      undo: () => w('undo'), redo: () => w('redo'), invite: (person, role) => w('invite', { who: person, role }), remove: person => w('remove', { who: person }),
      install: (id, program) => w('install', { id, program }), uninstall: id => w('uninstall', { id }), print: () => r('print'), about: () => r('about'),
    };
  }
}
