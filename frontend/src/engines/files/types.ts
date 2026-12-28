import type { Output } from '../../lib/files.ts';
import type { Option, Values } from '../options.ts';
export interface Ctx {
  progress: (done: number, label?: string) => void;
  note: (text: string) => void;
}
export interface FileEngine {
  accept: string;
  /** What to call the files in the drop area, such as "PDF" or "picture". */
  noun: string;
  multiple?: boolean;
  min?: number;
  options?: Option[];
  action: string;
  run: (files: File[], v: Values, ctx: Ctx) => Promise<Output[]>;
}
