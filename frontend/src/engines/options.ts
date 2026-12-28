export type Values = Record<string, string | number | boolean>;
type When = { showIf?: (v: Values) => boolean; hint?: string };
export type Option = When & { id: string; label: string } & (
    | { type: 'select'; choices: [value: string, label: string][]; default: string }
    | { type: 'number'; default: number; min?: number; max?: number; step?: number; unit?: string }
    | { type: 'range'; default: number; min: number; max: number; step?: number; unit?: string }
    | { type: 'text' | 'password' | 'textarea' | 'color' | 'date'; default: string; placeholder?: string }
    | { type: 'checkbox'; default: boolean }
    | { type: 'image'; default: string }
  );
export const defaults = (options: Option[] = []): Values =>
  Object.fromEntries(options.map((o) => [o.id, o.default]));
/** An error whose message is safe and useful to show to a visitor. */
export class UserError extends Error {
  /** `tool` is the slug of a tool that can fix the problem. The message then links to it. */
  constructor(
    message: string,
    readonly tool?: string,
  ) {
    super(message);
  }
}
