import type { Tool } from '@/tools/types';
export const Icon = ({ name, className = '' }: { name: string; className?: string }) => (
  <svg className={`icon ${className}`} aria-hidden="true">
    <use href={`/icons.svg#${name}`} />
  </svg>
);

/** Two plates of glass. Converters show both formats, everything else shows a symbol. */
export function ToolIcon({ icon, category, big }: Pick<Tool, 'icon' | 'category'> & { big?: boolean }) {
  const [a, b] = icon.split('>');
  return (
    <span className={`ti c-${category}${big ? ' big' : ''}`} aria-hidden="true">
      <span className="b">{b ? a : ''}</span>
      <span className="f">
        {b ?? (
          <svg>
            <use href={`/icons.svg#${icon}`} />
          </svg>
        )}
      </span>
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
