import type { Option, Values } from '../options.ts';
export interface TextResult {
  text?: string;
  rows?: [string, string][];
}
export interface TextEngine {
  /** false when the tool only needs options, such as a generator. */
  input?: false | { label?: string; placeholder?: string; sample: string };
  options?: Option[];
  run: (input: string, v: Values) => string | TextResult | Promise<string | TextResult>;
  /** File extension for the download button. */
  ext?: string;
  mono?: boolean;
  /** Adds a "make another" button. */
  again?: boolean;
}
