// Convert the homepage, rendered by Docusaurus from React components without any Markdown source, into Markdown
import TurndownService from 'turndown';

const siteUrl = 'https://fast-check.dev/';

const turndown = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  // Images embedded as objects (eg.: the sponsors) have no content, so turndown sees them as blank
  blankReplacement: (_, node) => {
    if (node.nodeName === 'OBJECT') {
      return `[${node.getAttribute('title') ?? ''}](${new URL(node.getAttribute('data'), siteUrl).href})`;
    } else {
      return node.isBlock ? '\n\n' : '';
    }
  },
});
turndown.remove(['button', 'svg']); // Copy button of the code block, illustrations of the features
turndown.addRule('image', {
  // Images are only kept as text, when their parent has no other: the logo as title, badges or avatars as link labels
  filter: 'img',
  replacement: (_, node) =>
    node.parentNode.textContent.trim() === '' ? turndown.escape(node.getAttribute('alt') ?? '') : '',
});
turndown.addRule('link', {
  // Absolute links on one line, separated when adjacent, and no link around blocks: they only lay them out
  filter: (node) => node.nodeName === 'A' && node.getAttribute('href') !== null,
  replacement: (content, node) => {
    const label = content.replace(/\s+/g, ' ').trim();
    if (label === '' || node.getElementsByTagName('div').length !== 0) {
      return content;
    } else {
      const separator = node.nextSibling?.nodeName === 'A' ? ' ' : '';
      return `[${label}](${new URL(node.getAttribute('href'), siteUrl).href})${separator}`;
    }
  },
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

export function homepageToMarkdown(html) {
  // Only keep the content: from the element targeted by "Skip to main content" to the footer
  const start = html.search(/ id="?__docusaurus_skipToContent_fallback/);
  const end = html.indexOf('<footer', start);
  if (start === -1 || end === -1) {
    throw new Error('Unable to find the content of the homepage');
  }
  const markdown = turndown.turndown(html.slice(html.indexOf('>', start) + 1, end));
  if (!markdown.startsWith('# ')) {
    throw new Error('Unexpected homepage content, it should start with its title');
  }
  return `${markdown}\n`;
}
