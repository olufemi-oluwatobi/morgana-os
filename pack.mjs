// Puts the check page together in out/, with the kernel inside it and the number the same events gave here.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs'; import { print } from './web/checks.js';
const b = readFileSync('web/kernel.wasm'), p = await print(await WebAssembly.compile(b)); mkdirSync('out', { recursive: true });
writeFileSync('out/kernel.js', `export default '${b.toString('base64')}';\n`); writeFileSync('out/index.html', readFileSync('web/index.html', 'utf8').replace('PRINT', p)); for (const f of ['morgana.js', 'checks.js']) copyFileSync('web/' + f, 'out/' + f); console.log(p);
