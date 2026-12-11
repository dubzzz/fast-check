// Write /index.md from the homepage HTML: built from React components, the homepage has no Markdown source
import { readFileSync, writeFileSync } from 'fs';
import path from 'path';
import TurndownService from 'turndown';

const buildDir = path.join(import.meta.dirname, '..', 'build');
const html = readFileSync(path.join(buildDir, 'index.html'), 'utf8');

// Only convert the content: from the element targeted by "Skip to main content" to the footer
const start = html.search(/ id="?__docusaurus_skipToContent_fallback/);
const end = html.indexOf('<footer', start);
if (start === -1 || end === -1) {
  throw new Error('Unable to find the content of the homepage');
}

const turndown = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced' });
turndown.remove(['button', 'svg']); // Copy button of the code block, illustrations of the features
turndown.addRule('lineBreak', { filter: 'br', replacement: () => ' ' }); // Line breaks of the quotes
turndown.addRule('layoutLink', {
  // Links around blocks, like the authors of the quotes, only lay them out
  filter: (node) => node.nodeName === 'A' && node.getElementsByTagName('div').length !== 0,
  replacement: (content) => content,
});
turndown.addRule('image', {
  // Images, sometimes inlined as data URLs, are only kept as text when their parent has no other: logo, badges, avatars
  filter: 'img',
  replacement: (_, node) => (node.parentNode.textContent.trim() === '' ? (node.getAttribute('alt') ?? '') : ''),
});
turndown.addRule('codeBlock', {
  // Docusaurus puts the language on <pre> and ends each line with a <br>
  filter: 'pre',
  replacement: (_, node) => {
    for (const br of Array.from(node.getElementsByTagName('br'))) {
      br.parentNode.replaceChild(node.ownerDocument.createTextNode('\n'), br);
    }
    const language = (node.getAttribute('class') ?? '').split(' ').find((c) => c.startsWith('language-')) ?? '';
    return `\n\n\`\`\`${language.slice('language-'.length)}\n${node.textContent.trimEnd()}\n\`\`\`\n\n`;
  },
});

const markdown = turndown.turndown(html.slice(html.indexOf('>', start) + 1, end));
if (!markdown.startsWith('# ')) {
  throw new Error('Unexpected homepage content, it should start with its title');
}
writeFileSync(path.join(buildDir, 'index.md'), `${markdown}\n`);
