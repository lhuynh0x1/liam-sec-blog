import { getArticles, articleUrl } from '../content.js';
import { SECTIONS } from '../config.js';

export async function GET() {
  const articles = await getArticles();
  return Response.json(articles.map(a => ({
    title: a.data.title,
    section: SECTIONS[a.data.section].title,
    url: articleUrl(a),
    excerpt: a.data.excerpt,
    tags: a.data.tags,
    text: a.body.replace(/[#*`\\]/g, '').replace(/\s+/g, ' '),
  })));
}
