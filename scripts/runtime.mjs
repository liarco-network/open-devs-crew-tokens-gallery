import { readFile } from 'node:fs/promises';
const major = (await readFile(new URL('../.node-version', import.meta.url), 'utf8')).trim();
const response = await fetch('https://nodejs.org/dist/index.json', { signal: AbortSignal.timeout(15000) });
if (!response.ok) throw new Error('Cannot verify Node releases');
const release = (await response.json()).find((r) => r.lts && r.version.startsWith('v' + major + '.'));
if (!release || release.version !== process.version) {
  throw new Error(`Expected latest Node ${major} LTS (${release?.version}), found ${process.version}`);
}
