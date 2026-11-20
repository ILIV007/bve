// bve — bundle the Worker into a single module for upload. Agent: Rick
import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';

mkdirSync(new URL('../dist', import.meta.url), { recursive: true });
await build({
  entryPoints: [new URL('../src/index.js', import.meta.url).pathname],
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  external: ['cloudflare:sockets'],
  outfile: new URL('../dist/worker.js', import.meta.url).pathname,
});
console.log('built dist/worker.js');
