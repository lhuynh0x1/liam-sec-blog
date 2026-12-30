import { getCollection, getEntry } from 'astro:content';

// Drafts show up in `npm run dev` but never in the published site.
export async function getArticles() {
  const articles = await getCollection('articles', ({ data }) => import.meta.env.DEV || !data.draft);
  return articles.sort((a, b) => b.data.date - a.data.date);
}

export async function getCertifications() {
  const certs = await getCollection('certifications');
  return certs.sort((a, b) => a.data.order - b.data.order);
}

export const getProfile = () => getEntry('profile', 'profile');

export const articleUrl = article => `/${article.data.section}/${article.id}/`;

export const formatDate = date =>
  date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
