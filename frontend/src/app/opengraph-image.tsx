import { site } from '@/site.config';
import { tools } from '@/tools/registry';
import { og, ogSize } from './og';
export const size = ogSize;
export const contentType = 'image/png';
export const alt = `${site.name}. ${site.tagline}.`;
export default function Image() {
  return og(site.name, `${tools.length} free tools for everyday jobs`);
}
