import { getTool, tools } from '@/tools/registry';
import { brandLine, og, ogSize } from '../../og';
type Props = { params: Promise<{ slug: string }> };
export const contentType = 'image/png';
// Made once, when the site is built.
export const dynamicParams = false;
export const generateStaticParams = () => tools.map((t) => ({ slug: t.slug }));
export const size = ogSize;
export const alt = 'The icon and name of a free online tool';
export default async function Image({ params }: Props) {
  const t = getTool((await params).slug)!;
  return og(
    t.name,
    brandLine(t.runsOn === 'browser' ? 'free, in your browser' : 'free, no account'),
    t.icon,
    t.category,
  );
}
