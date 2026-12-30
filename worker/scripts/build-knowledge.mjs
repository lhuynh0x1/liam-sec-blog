// Collects the site's Markdown content into the text the chatbot answers from.
// Drafts are left out, because the chatbot is public.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const content = new URL('../../src/content/', import.meta.url);

const files = readdirSync(content, { recursive: true }).filter(f => f.endsWith('.md')).sort();
const published = files
  .map(path => ({ path, text: readFileSync(new URL(path, content), 'utf8').replace(/\r\n/g, '\n').trim() }))
  .filter(({ path, text }) => {
    const frontmatter = text.match(/^---\n([\s\S]*?)\n---/);
    if (!frontmatter) throw new Error(`${path} has no frontmatter`);
    return !/^draft:\s*["']?true\b/im.test(frontmatter[1]);
  });

const knowledge = published.map(({ path, text }) => `<file path="${path}">\n${text}\n</file>`).join('\n\n');

writeFileSync(new URL('../src/knowledge.json', import.meta.url), JSON.stringify(knowledge));
console.log(`knowledge.json: ${published.length} of ${files.length} files, ${knowledge.length} characters`);
