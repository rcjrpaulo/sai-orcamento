// Content files: front matter + HTML with {{name}}, {{link:/path/}}, {{#flag}}...{{/flag}} and {{^flag}}...{{/flag}}.
import { esc } from '../core/text.js';

export function parseContent(text, file) {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
  if (!match) throw new Error(`${file}: no front matter`);
  const meta = {};
  for (const line of match[1].split('\n')) {
    const at = line.indexOf(':');
    if (at < 1) throw new Error(`${file}: invalid front matter line "${line}"`);
    meta[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  for (const key of ['title', 'description']) if (!meta[key]) throw new Error(`${file}: missing "${key}"`);
  return { meta, body: match[2] };
}

/** `variables` are escaped. An unknown name is an error, so that a typo does not go live. */
export function render(body, { variables, flags, link, file }) {
  const lookup = (source, name) => {
    if (!Object.hasOwn(source, name)) throw new Error(`${file}: unknown name {{${name}}}`);
    return source[name];
  };
  return body
    .replace(/\{\{([#^])(\w+)\}\}([\s\S]*?)\{\{\/\2\}\}/g, (_, kind, name, inner) =>
      Boolean(lookup(flags, name)) === (kind === '#') ? inner : ''
    )
    .replace(/\{\{link:([^}]+)\}\}/g, (_, path) => link(path))
    .replace(/\{\{(\w+)\}\}/g, (_, name) => esc(lookup(variables, name)));
}
