import { getTool } from '@/tools/registry';
import type { CategoryId } from '@/tools/types';
import { og, ogSize } from '../../og';
export const size = ogSize;
export const contentType = 'image/png';
export const alt = 'Free online tool';
const tint: Record<CategoryId, string> = {
  pdf: '#e0484d',
  image: '#e8950c',
  text: '#d6478f',
  web: '#2f72e4',
  dev: '#7a52e0',
  units: '#0f9f8d',
  calculators: '#e4672a',
  binary: '#6f9612',
  everyday: '#1597c4',
};
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const t = getTool((await params).slug)!;
  return og(t.name, t.description, tint[t.category]);
}
