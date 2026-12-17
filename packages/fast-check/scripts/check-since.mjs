// Fail when a declaration exported by fast-check lacks a valid `@since` tag.
//
// It reads the API model written by API Extractor (`pnpm run api-extractor` runs it right after), so it checks
// exactly what the package exposes: every function overload, class, interface, type alias, enum and variable
// reachable from the entry point, whatever file it is declared in.
import { readFileSync } from 'node:fs';

const ApiModelUrl = new URL('../docs/fast-check.api.json', import.meta.url);
const SinceValueRegex = /^\d+\.\d+\.\d+(?: \(.+\))?$/;

/**
 * Extract the contents of all the occurrences of a block tag from a doc comment as normalized by API Extractor,
 * eg.: `@since\n *\n * 0.0.1` gives `['0.0.1']`
 */
function extractBlockTagContents(docComment, tagName) {
  const lines = docComment
    .replace(/^\s*\/\*\*/, '')
    .replace(/\*\/\s*$/, '')
    .split('\n')
    .map((line) => line.replace(/^\s*\* ?/, '').trim());
  const contents = [];
  let current = undefined;
  for (const line of lines) {
    if (line.startsWith('@')) {
      if (current !== undefined) contents.push(current);
      current = line === tagName || line.startsWith(`${tagName} `) ? line.slice(tagName.length) : undefined;
    } else if (current !== undefined) {
      current += ` ${line}`;
    }
  }
  if (current !== undefined) contents.push(current);
  return contents.map((content) => content.replace(/\s+/g, ' ').trim());
}

const apiModel = JSON.parse(readFileSync(ApiModelUrl, 'utf8'));
const errors = [];
let numChecked = 0;
for (const entryPoint of apiModel.members) {
  for (const item of entryPoint.members) {
    ++numChecked;
    const label = `${item.kind} ${item.name}${item.overloadIndex > 1 ? ` (overload ${item.overloadIndex})` : ''}`;
    const sinceContents = extractBlockTagContents(item.docComment ?? '', '@since');
    if (sinceContents.length === 0) {
      errors.push(`${label}: missing @since`);
    } else if (sinceContents.length > 1) {
      errors.push(`${label}: more than one @since`);
    } else if (!SinceValueRegex.test(sinceContents[0])) {
      errors.push(`${label}: invalid "@since ${sinceContents[0]}", expected "@since X.Y.Z" or "@since X.Y.Z (note)"`);
    }
  }
}

if (numChecked === 0) {
  console.error(`No exported declaration found in ${ApiModelUrl.pathname}`);
  process.exitCode = 1;
} else if (errors.length !== 0) {
  console.error(`Exported declarations must state the version introducing them with a @since tag:`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exitCode = 1;
} else {
  console.log(`All ${numChecked} exported declarations have a valid @since tag`);
}
