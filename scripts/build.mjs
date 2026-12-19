// bve — bundle the Worker into a single module for upload. Agent: Rick
import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

mkdirSync(fileURLToPath(new URL('../dist', import.meta.url)), { recursive: true });
await build({
  entryPoints: [fileURLToPath(new URL('../src/index.js', import.meta.url))],
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  // v1.4.0 (I): minify the shipped bundle — the panel source stays
  // readable in the repo; the deployed artifact is not greppable.
  minify: true,
  external: ['cloudflare:sockets'],
  outfile: fileURLToPath(new URL('../dist/worker.js', import.meta.url)),
});
console.log('built dist/worker.js');
