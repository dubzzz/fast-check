// docusaurus-plugin-llms writes the Markdown version of the page /docs/x/ to /docs/x.md.
// Page URLs end with a slash, so move it to the page URL + index.md (/docs/x/index.md),
// update the links pointing to it, and serve llms.txt as the Markdown version of / (/index.md).
import { existsSync } from 'fs';
import { copyFile, readdir, readFile, rename, writeFile } from 'fs/promises';
import path from 'path';

const buildDir = path.join(import.meta.dirname, '..', 'build');

const movedFiles = [];
for (const file of await readdir(buildDir, { recursive: true })) {
  if (!file.endsWith('.md')) continue;
  const page = file.slice(0, -'.md'.length);
  if (!existsSync(path.join(buildDir, page, 'index.html'))) {
    throw new Error(`No page found for ${file}`);
  }
  const target = path.join(page, 'index.md');
  await rename(path.join(buildDir, file), path.join(buildDir, target));
  movedFiles.push(target);
}

// Links to Markdown files are absolute: https://fast-check.dev/docs/x.md or https://fast-check.dev/docs/x.md#anchor
const markdownLink = /(https:\/\/fast-check\.dev\/[^)#" \n]+)\.md(?=[)#" \n]|$)/g;
for (const file of ['llms.txt', 'llms-full.txt', ...movedFiles]) {
  const filePath = path.join(buildDir, file);
  const content = await readFile(filePath, 'utf8');
  await writeFile(filePath, content.replace(markdownLink, '$1/index.md'));
}

await copyFile(path.join(buildDir, 'llms.txt'), path.join(buildDir, 'index.md'));
