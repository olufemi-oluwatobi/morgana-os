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

  raw(ask) {
    const b = enc.encode(JSON.stringify(ask)), x = this.#x, p = x.alloc(b.length);
    new Uint8Array(x.memory.buffer, p, b.length).set(b);
    const r = BigInt.asUintN(64, x.call(p, b.length)), at = Number(r >> 32n), n = Number(r & 0xffffffffn);
    const out = JSON.parse(dec.decode(new Uint8Array(x.memory.buffer, at, n)));
    x.free(at, n);
    if ('no' in out) throw new No(out.no);
    return out.ok;
  }
  #write(ask) {
    const out = this.raw({ at: this.now(), ...ask });
    if (out.step) { this.keep(ask.space, out.step); for (const [who, ids] of Object.entries(out.tell)) this.#queue.push([ask.space, who, ids]); this.#pass(); }
    return out;
  }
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
  load(space, log) { return this.raw({ do: 'load', space, log }); }
  /** Someone (a person or a program) in one space. Everything they do goes through this. */
  as(who, space) {
    const w = (d, more) => this.#write({ as: who, space, do: d, ...more }), r = (d, more) => this.raw({ as: who, space, do: d, ...more });
    return {
      put: (kind, f, source) => w('put', { kind, f, source }), change: (...edits) => w('change', { edits: edits.map(([id, set]) => ({ id, set })) }), bin: (...ids) => w('bin', { ids }),
      find: (q = {}) => r('find', typeof q === 'string' ? { words: q } : q), get: id => r('find', { id })[0] ?? null,
      watch: (kinds, hear) => { r('watch', { kinds: [].concat(kinds) }); this.#ears.set(space + '\n' + who, hear); },
      undo: () => w('undo'), redo: () => w('redo'), invite: (person, role) => w('invite', { who: person, role }), remove: person => w('remove', { who: person }),
      install: (id, program) => w('install', { id, program }), uninstall: id => w('uninstall', { id }), print: () => r('print'), log: since => r('log', { since }),
    };
  }
}
