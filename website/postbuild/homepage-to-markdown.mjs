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

// Sponsors as their nicknames by tier, read from the SVG made by sponsorkit
const sponsors = new TurndownService();
sponsors.remove(['style', 'a']);
sponsors.addRule('tier', {
  filter: (node) => node.getAttribute('class') === 'sponsorkit-tier-title',
  replacement: (content, node) => {
    const ids = [];
    let link = node.nextElementSibling;
    while (link?.getAttribute('class') === 'sponsorkit-link') {
      ids.push(sponsors.escape(link.getAttribute('id')));
      link = link.nextElementSibling;
    }
    return `\n\n${content.trim()}: ${ids.join(', ')}\n\n`;
  },
});

const turndown = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  // The sponsors SVG, embedded as an <object>, is blank for turndown
  blankReplacement: (_, node) => {
    if (node.nodeName === 'OBJECT') {
      const svg = readFileSync(path.join(buildDir, node.getAttribute('data')), 'utf8');
      const lines = sponsors
        .turndown(svg)
        .split('\n')
        .map((line) => line.trim());
      return `\n\n${lines.filter((line) => line !== '').join('\n\n')}\n\n`;
    } else {
      return node.isBlock ? '\n\n' : '';
    }
  },
});
turndown.remove(['button', 'svg']); // Copy button of the code block, illustrations of the features
turndown.addRule('lineBreak', { filter: 'br', replacement: () => ' ' }); // Line breaks of the quotes
turndown.addRule('layoutLink', {
  // Links around blocks, like the authors of the quotes, only lay them out
  filter: (node) => node.nodeName === 'A' && node.getElementsByTagName('div').length !== 0,
  replacement: (content) => content,
});
const contributorsFile = path.join(
  import.meta.dirname,
  '..',
  'src/components/HomepageContributors/all-contributors.json',
);
const loginByProfile = new Map(
  JSON.parse(readFileSync(contributorsFile, 'utf8')).contributors.map((c) => [c.profile, c.login]),
);
turndown.addRule('contributor', {
  // Contributors as their GitHub nicknames, rather than as links around their avatars
  filter: (node) => node.nodeName === 'A' && loginByProfile.has(node.getAttribute('href')) && node.textContent === '',
  replacement: (_, node) =>
    turndown.escape(loginByProfile.get(node.getAttribute('href'))) + (node.nextSibling?.nodeName === 'A' ? ', ' : ''),
});
turndown.addRule('image', {
  // Images, sometimes inlined as data URLs, are only kept as text when their parent has no other: logo, badges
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
