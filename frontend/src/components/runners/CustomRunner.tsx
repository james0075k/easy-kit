'use client';
import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';
const from = (k: keyof typeof import('./custom')) =>
  dynamic(() => import('./custom').then((m) => m[k] as ComponentType));
const json = (edit: boolean) => {
  const C = dynamic(() => import('./JsonTree'));
  return function Json() {
    return <C edit={edit} />;
  };
};
const parts: Record<string, ComponentType> = {
  'scan-to-pdf': dynamic(() => import('./Scan')),
  'json-viewer': json(false),
  'json-editor': json(true),
  'image-to-base64': from('ImageToBase64'),
  'base64-to-image': from('Base64ToImage'),
  'what-is-my-browser': from('Browser'),
  'what-is-my-user-agent': from('Agent'),
  'what-is-my-screen-resolution': from('Screen'),
  'qr-code-generator': from('QrMake'),
  'qr-code-decoder': from('QrRead'),
  'open-multiple-urls': from('OpenUrls'),
  'currency-converter': from('Currency'),
  'color-converter': from('Color'),
  'youtube-thumbnail-downloader': from('YouTube'),
  'what-is-my-ip': from('MyIp'),
  'ip-address-lookup': from('IpLookup'),
};
export const customSlugs = Object.keys(parts);
export default function CustomRunner({ slug }: { slug: string }) {
  const C = parts[slug];
  return <C />;
}
