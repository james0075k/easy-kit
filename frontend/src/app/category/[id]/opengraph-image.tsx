import { categories, getCategory, toolsIn } from '@/tools/registry';
import { brandLine, og, ogSize } from '../../og';
type Props = { params: Promise<{ id: string }> };
// Made once, when the site is built.
export const dynamicParams = false;
export const generateStaticParams = () => categories.map((c) => ({ id: c.id }));
export const size = ogSize;
export const contentType = 'image/png';
export const alt = 'A group of free online tools';
export default async function Image({ params }: Props) {
  const c = getCategory((await params).id)!,
    list = toolsIn(c.id);
  return og(c.name, brandLine(`${list.length} free tools`), `line:${c.icon}`, c.id);
}
