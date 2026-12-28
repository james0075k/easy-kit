export type CategoryId =
  'pdf' | 'image' | 'text' | 'web' | 'dev' | 'units' | 'calculators' | 'binary' | 'everyday';

export interface Category {
  id: CategoryId;
  name: string;
  short: string;
  description: string;
  icon: string;
}

/** Which interface a tool opens with. Each value maps to one component in components/runners. */
export type Runner =
  'files' | 'pages' | 'editor' | 'compare' | 'text' | 'unit' | 'calc' | 'crop' | 'web' | 'ai' | 'custom';

/** Where the work happens. This is shown to visitors, so it must be true. */
export type RunsOn = 'browser' | 'server';

export interface Tool {
  slug: string;
  name: string;
  /** One plain sentence. Used on cards, in meta descriptions and as the direct answer. */
  description: string;
  category: CategoryId;
  runner: Runner;
  runsOn: RunsOn;
  /** A lucide icon name, or "JPG>PNG" for a two-format badge. */
  icon: string;
  /** Extra words people search for. */
  keywords?: string;
  /** File types this tool accepts, used by the "drop a file" suggestions. */
  accepts?: ('pdf' | 'image' | 'word' | 'excel' | 'powerpoint' | 'ico' | 'subtitle' | 'heic')[];
  /** One honest sentence about what the tool does not do. */
  limit?: string;
}
