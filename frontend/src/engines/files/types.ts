import type { Output } from '../../lib/files.ts';
import type { Option, Values } from '../options.ts';
export interface Ctx {
  progress: (done: number, label?: string) => void;
  note: (text: string) => void;
  /** Fires when the visitor presses Stop. `progress` also throws then, which ends the work at the next step. */
  signal?: AbortSignal;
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
