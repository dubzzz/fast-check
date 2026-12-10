// Convert the homepage, rendered by Docusaurus from React components without any Markdown source, into Markdown
// Not a generic converter: it only handles the tags rendered by the homepage
const siteUrl = 'https://fast-check.dev/';
const inlineTags = new Set(['a', 'b', 'br', 'code', 'img', 'span']);
const skippedTags = new Set(['button', 'svg']); // Copy button of the code block, illustrations of the features
const entities = { amp: '&', apos: "'", gt: '>', lt: '<', nbsp: ' ', quot: '"' };

function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (entity, name) => {
    if (name.startsWith('#x')) {
      return String.fromCodePoint(Number.parseInt(name.slice(2), 16));
    } else if (name.startsWith('#')) {
      return String.fromCodePoint(Number.parseInt(name.slice(1), 10));
    } else {
      return entities[name] ?? entity;
    }
  });
}

// Value of an attribute of a minified tag: name=value, name="value" or name='value'
function attributeOf(tag, name) {
  const start = tag.indexOf(` ${name}=`);
  if (start === -1) {
    return undefined;
  }
  const valueStart = start + name.length + 2;
  const quote = tag[valueStart];
  if (quote === '"' || quote === "'") {
    return decodeEntities(tag.slice(valueStart + 1, tag.indexOf(quote, valueStart + 1)));
  } else {
    const valueEnd = tag.indexOf(' ', valueStart);
    return decodeEntities(tag.slice(valueStart, valueEnd === -1 ? undefined : valueEnd));
  }
}

export function homepageToMarkdown(html) {
  // Only keep the content: from the element targeted by "Skip to main content" to the footer
  const start = html.search(/ id="?__docusaurus_skipToContent_fallback/);
  const end = html.indexOf('<footer', start);
  if (start === -1 || end === -1) {
    throw new Error('Unable to find the content of the homepage');
  }
  const content = html.slice(html.indexOf('>', start) + 1, end);

  const blocks = [];
  let line = '';
  let prefix = ''; // Prefix of the current block, eg.: '## ' for a heading
  let links = []; // Links being read, with the position of their label in line
  let skippedTag = undefined;
  let code = undefined; // Code block being read
  const flush = () => {
    const text = line.replace(/\s+/g, ' ').trim();
    if (text !== '') {
      blocks.push(prefix + text);
    }
    line = '';
    prefix = '';
    links = []; // Links wrapping blocks only lay them out
  };
  const appendLink = (markdown) => {
    line += line.endsWith(')') ? ` ${markdown}` : markdown; // Badges or avatars only separated by CSS
  };

  for (let index = 0; index < content.length;) {
    if (content.startsWith('<!--', index)) {
      index = content.indexOf('-->', index) + 3;
      continue;
    }
    if (content[index] !== '<') {
      const textEnd = content.indexOf('<', index);
      const text = decodeEntities(content.slice(index, textEnd === -1 ? undefined : textEnd));
      index = textEnd === -1 ? content.length : textEnd;
      if (skippedTag !== undefined) {
        continue;
      } else if (code !== undefined) {
        code.text += text;
      } else {
        line += text.replace(/[\\`*_[\]<>]/g, '\\$&');
      }
      continue;
    }
    const tagEnd = content.indexOf('>', index);
    const tag = content.slice(index + 1, tagEnd);
    index = tagEnd + 1;
    const closing = tag.startsWith('/');
    const name = (closing ? tag.slice(1) : tag).split(/[\s/]/)[0].toLowerCase();

    if (skippedTag !== undefined) {
      if (closing && name === skippedTag) {
        skippedTag = undefined;
      }
    } else if (code !== undefined) {
      if (name === 'br') {
        code.text += '\n';
      } else if (closing && name === 'pre') {
        blocks.push(`\`\`\`${code.language}\n${code.text.trimEnd()}\n\`\`\``);
        code = undefined;
      }
    } else if (skippedTags.has(name)) {
      if (!closing && !tag.endsWith('/')) {
        skippedTag = name;
      }
    } else if (!inlineTags.has(name)) {
      flush();
      if (!closing && name === 'pre') {
        const language = (attributeOf(tag, 'class') ?? '').split(' ').find((c) => c.startsWith('language-'));
        code = { language: language === undefined ? '' : language.slice('language-'.length), text: '' };
      } else if (!closing && /^h[1-6]$/.test(name)) {
        prefix = `${'#'.repeat(Number(name[1]))} `;
      } else if (!closing && name === 'object') {
        // Image embedded as an object, eg.: the sponsors
        blocks.push(`[${attributeOf(tag, 'title') ?? ''}](${new URL(attributeOf(tag, 'data'), siteUrl).href})`);
      }
    } else if (name === 'a') {
      if (!closing) {
        links.push({ href: new URL(attributeOf(tag, 'href') ?? '', siteUrl).href, start: line.length, alt: '' });
      } else if (links.length !== 0) {
        const link = links.pop();
        const label = line.slice(link.start).trim() || link.alt; // Image only links use the text of their image
        line = line.slice(0, link.start);
        if (label !== '') {
          appendLink(`[${label}](${link.href})`);
        }
      }
    } else if (name === 'img') {
      // Images are only kept as text: as title when in a heading, as label for links having no other text
      const alt = attributeOf(tag, 'alt') ?? '';
      if (prefix !== '') {
        line += alt;
      } else if (links.length !== 0) {
        links[links.length - 1].alt = alt;
      }
    } else if (name === 'b') {
      line += '**';
    } else if (name === 'br') {
      line += ' ';
    }
  }
  flush();
  if (blocks.length === 0 || !blocks[0].startsWith('# ')) {
    throw new Error('Unexpected homepage content, it should start with its title');
  }
  return `${blocks.join('\n\n')}\n`;
}
