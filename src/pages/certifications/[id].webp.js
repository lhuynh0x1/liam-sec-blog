// Small previews of the certificates, made at build time from the full images.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { getCertifications } from '../../content.js';

export async function getStaticPaths() {
  return (await getCertifications())
    .filter(c => c.data.featured && c.data.certificate)
    .map(c => ({ params: { id: c.id }, props: { file: c.data.certificate } }));
}

export async function GET({ props }) {
  const image = await readFile(path.join(process.cwd(), 'public', props.file));
  return new Response(await sharp(image).resize({ width: 1100 }).webp({ quality: 82 }).toBuffer(), {
    headers: { 'Content-Type': 'image/webp' },
  });
}
