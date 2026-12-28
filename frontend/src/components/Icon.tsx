import type { Tool } from '@/tools/types';
export const Icon = ({ name, className = '' }: { name: string; className?: string }) => (
  <svg className={`icon ${className}`} aria-hidden="true">
    <use href={`/icons.svg#${name}`} />
  </svg>
);

/** The class that gives a file type its own colour. The colours are listed in globals.css, part 6. */
export const typeClass = (label: string) => `k-${label.toLowerCase().replace(/[^a-z0-9]/g, '')}`;

/** Two plates that act out the job. Converters show both formats, each in the colour of its file type. */
export function ToolIcon({ icon, category, big }: Pick<Tool, 'icon' | 'category'> & { big?: boolean }) {
  const [a, b] = icon.split('>');
  const className = `ti c-${category}${big ? ' big' : ''}`;
  if (!b)
    return (
      <span className={className} aria-hidden="true">
        <svg className="pic">
          <use href={`/icons.svg#t-${icon}`} />
        </svg>
      </span>
    );
  // A lower-case right side is a line icon, as in "HTML>indent-increase".
  const sign = /^[a-z]/.test(b);
  return (
    <span className={className} aria-hidden="true">
      <span className={`b ${typeClass(a)}`}>{a}</span>
      <span className={`f ${typeClass(sign ? a : b)}`}>
        {sign ? (
          <svg>
            <use href={`/icons.svg#${b}`} />
          </svg>
        ) : (
          b
        )}
      </span>
    </span>
  );
}

const sameAs: Record<string, string> = {
  docx: 'doc',
  odt: 'doc',
  rtf: 'doc',
  xlsx: 'xls',
  ods: 'xls',
  pptx: 'ppt',
  odp: 'ppt',
  jpeg: 'jpg',
  htm: 'html',
};
/** A small page in the colour of the file's type, for lists of files. */
export function FileIcon({ name }: { name: string }) {
  const end = /\.([a-z0-9]{1,5})$/i.exec(name)?.[1].toLowerCase() ?? '';
  const type = sameAs[end] ?? end;
  return (
    <span className={`fi ${typeClass(type)}`} aria-hidden="true">
      {type.slice(0, 4).toUpperCase()}
    </span>
  );
}
export const Logo = () => (
  <svg className="logo" viewBox="0 0 32 32" aria-hidden="true">
    <rect x="2" y="2" width="19" height="19" rx="6" fill="#0f9f8d" transform="rotate(-8 11 11)" />
    <rect x="11" y="11" width="19" height="19" rx="6" fill="#e8950c" fillOpacity=".82" />
    <path d="M12.4 21.5V17a6 6 0 0 1 6-6h3.4v4.6a6 6 0 0 1-6 6z" fill="#fff" fillOpacity=".78" />
  </svg>
);
