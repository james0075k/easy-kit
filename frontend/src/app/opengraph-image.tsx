import { site } from '@/site.config';
import { og, ogSize } from './og';
export const size = ogSize;
export const contentType = 'image/png';
export const alt = site.name;
export default function Image() {
  return og('Free tools for files, text and code', site.tagline + '.');
}
