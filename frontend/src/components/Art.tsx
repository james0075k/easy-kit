/* Pictures for empty places, made of the same plates as the tool icons. They only decorate: the words beside them say
   the same thing. The colours are set on .art in globals.css. */
const pictures = {
  /** Pages falling into a glass tray. */
  drop: (
    <>
      <g className="fall">
        <rect className="two" x="42" y="14" width="42" height="54" rx="8" transform="rotate(-10 63 41)" />
        <path className="on" d="M53 32h18M55 43h13" transform="rotate(-10 63 41)" />
        <rect className="one" x="78" y="8" width="42" height="54" rx="8" transform="rotate(8 99 35)" />
        <path className="on" d="M89 26h20M89 37h13" transform="rotate(8 99 35)" />
      </g>
      <path
        className="glass-plate"
        d="M22 64c0-5 4-8 8-8h22c5 0 6 12 12 12h32c6 0 7-12 12-12h22c4 0 8 3 8 8v36c0 7-5 12-12 12H34c-7 0-12-5-12-12z"
      />
      <path className="ink" d="M80 78v20M71 90l9 9 9-9" />
    </>
  ),
  /** A row of plates with one missing. */
  lost: (
    <>
      <rect className="one" x="6" y="36" width="42" height="52" rx="10" />
      <rect className="gap" x="58" y="36" width="42" height="52" rx="10" />
      <rect className="one" x="110" y="36" width="42" height="52" rx="10" />
      <path className="on" d="M17 54h20M17 66h12M121 54h20M121 66h12" />
      <rect
        className="glass-plate"
        x="66"
        y="60"
        width="42"
        height="52"
        rx="10"
        transform="rotate(24 87 86)"
      />
      <path className="ink" d="M78 78h18M78 90h11" transform="rotate(24 87 86)" />
    </>
  ),
  /** A glass over an empty plate. */
  none: (
    <>
      <rect className="one" x="26" y="16" width="70" height="80" rx="13" transform="rotate(-6 61 56)" />
      <path className="on" d="M42 38h30M42 52h16" transform="rotate(-6 61 56)" />
      <path className="ink thick" d="M113 91l18 18" />
      <circle className="glass-plate" cx="92" cy="70" r="30" />
      <path className="ink" d="M83 61l18 18M101 61L83 79" />
    </>
  ),
  /** One plate, cracked in two. */
  broken: (
    <>
      <path
        className="one"
        d="M44 14h36l-10 26 14 16-14 18 8 28H44c-7 0-12-5-12-12V26c0-7 5-12 12-12z"
        transform="rotate(-5 56 58)"
      />
      <path
        className="glass-plate"
        d="M90 18h26c7 0 12 5 12 12v64c0 7-5 12-12 12H88l-8-28 14-18-14-16z"
        transform="rotate(5 104 62)"
      />
      <path className="on" d="M44 38h16M44 52h14" transform="rotate(-5 56 58)" />
      <path className="ink" d="M104 44v20M104 76v.5" transform="rotate(5 104 62)" />
    </>
  ),
};
export const Art = ({ name, small }: { name: keyof typeof pictures; small?: boolean }) => (
  <svg className={`art${small ? ' small-art' : ''}`} viewBox="0 0 158 120" aria-hidden="true">
    {pictures[name]}
  </svg>
);
