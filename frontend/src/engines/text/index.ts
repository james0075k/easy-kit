import { codes } from './codes.ts';
import { data } from './data.ts';
import type { TextEngine } from './types.ts';
import { web } from './web.ts';
import { writing } from './writing.ts';
export const textEngines: Record<string, TextEngine> = { ...writing, ...codes, ...data, ...web };
export type { TextEngine, TextResult } from './types.ts';
