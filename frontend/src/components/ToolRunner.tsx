'use client';
import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';
import type { Runner } from '@/tools/types';
/** Each kind of tool is its own download, so a page only loads the code that it needs. */
const runners: Record<Runner, ComponentType<{ slug: string }>> = {
  files: dynamic(() => import('./runners/FilesRunner')),
  pages: dynamic(() => import('./runners/PagesRunner')),
  editor: dynamic(() => import('./runners/EditorRunner')),
  compare: dynamic(() => import('./runners/CompareRunner')),
  text: dynamic(() => import('./runners/TextRunner')),
  unit: dynamic(() => import('./runners/UnitRunner')),
  calc: dynamic(() => import('./runners/CalcRunner')),
  crop: dynamic(() => import('./runners/CropRunner')),
  web: dynamic(() => import('./runners/WebRunner')),
  ai: dynamic(() => import('./runners/AiRunner')),
  custom: dynamic(() => import('./runners/CustomRunner')),
};
export function ToolRunner({ slug, runner }: { slug: string; runner: Runner }) {
  const R = runners[runner];
  return <R slug={slug} />;
}
