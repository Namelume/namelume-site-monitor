import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { RegistryDirectory } from '../engine/bootstrap.ts';
import { checkSite } from '../engine/checkSite.ts';
import { parseSite } from '../engine/domain.ts';
import { fileCache } from '../engine/fileCache.ts';
import { realNetwork } from '../engine/network.ts';
import { formatResult } from './format.ts';

const root = join(import.meta.dirname, '..', '..');

/** Saves to the next free version number, so an older file is never overwritten. */
async function save(text: string): Promise<string> {
  const folder = join(root, 'reports');
  await mkdir(folder, { recursive: true });
  let version = 1;
  while (existsSync(join(folder, `real-checks_v${version}.txt`))) version++;
  const name = `real-checks_v${version}.txt`;
  await writeFile(join(folder, name), text);
  return `reports/${name}`;
}

const args = process.argv.slice(2);
const inputs = args.filter((arg) => arg !== '--save');

if (inputs.length === 0) {
  console.log('Type one or more domains. Example: npm run check -- example.com');
  process.exitCode = 1;
} else {
  const directory = new RegistryDirectory(
    realNetwork,
    fileCache(join(root, '.cache', 'registry-list.json')),
  );
  const output: string[] = [
    `Namelume Site Monitor: checked on ${new Date().toLocaleString('en-GB')}`,
  ];
  console.log(output[0]);

  for (const [index, input] of inputs.entries()) {
    const parsed = parseSite(input);
    let text: string;
    if (parsed.ok) {
      if (index > 0) await realNetwork.sleep(500); // Be polite to the registries.
      text = formatResult(await checkSite(parsed.site, realNetwork, directory));
    } else {
      text = `${input}: SKIPPED\n    ${parsed.reason}`;
      process.exitCode = 1;
    }
    const block = `\n${'-'.repeat(60)}\n${text}`;
    console.log(block);
    output.push(block);
  }

  if (args.includes('--save')) {
    console.log(`\nSaved to: ${await save(`${output.join('\n')}\n`)}`);
  }
}
