import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const source = readFileSync(new URL('worker/index.js', root), 'utf8');
const shell = readFileSync(new URL('dist/client/index.html', root), 'utf8');
mkdirSync(new URL('dist/server/', root), { recursive: true });
writeFileSync(new URL('dist/server/index.js', root), 'const ACADEMY_SHELL = ' + JSON.stringify(shell) + ';\n' + source);
