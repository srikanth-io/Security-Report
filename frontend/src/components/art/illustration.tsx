import * as React from 'react';
import { blob, seeded } from './blob';
import { DRAWINGS, type DrawingName } from './drawings';

export type { DrawingName };

/** The picture of an empty page: a fine line drawing on one pale shape made from its name. Use every name once. */
export function Illustration({ name }: { name: DrawingName }) {
  const ground = React.useMemo(() => blob(seeded(`drawing:${name}`), 100, 74, 88, 62, 0.3), [name]);
  return (
    <svg aria-hidden="true" data-art={name} viewBox="0 0 200 140" className="art h-[126px] w-[180px] max-w-full">
      <path className="art-ground" d={ground} />
      <g className="art-drawing" dangerouslySetInnerHTML={{ __html: DRAWINGS[name] }} />
    </svg>
  );
}
