import * as React from 'react';
import { cn } from '../../lib/utils';
import type { GlobeItem } from './globe-canvas';

const GlobeCanvas = React.lazy(() => import('./globe-canvas'));

let supported: boolean | undefined;
/** Checked once with a throwaway canvas, so a machine without WebGL just shows no globe. */
export function hasWebGL(): boolean {
  if (supported === undefined) {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      supported = !!gl;
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      supported = false;
    }
  }
  return supported;
}

/** A globe that fails (lost driver, blocked download) must not take the page with it. */
class Quiet extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * Interactive 3D globe. It is a picture of data that is also on the page as
 * text and links, so it is hidden from screen readers and the keyboard.
 * three.js is downloaded only when the first globe is shown.
 */
export function Globe({ className, ...props }: { className?: string; items: GlobeItem[]; focus?: string | null; dark?: boolean; onSelect?: (id: string) => void }) {
  return (
    <div aria-hidden="true" className={cn('relative overflow-hidden', className)}>
      {hasWebGL() && (
        <Quiet>
          <React.Suspense fallback={null}>
            <GlobeCanvas {...props} />
          </React.Suspense>
        </Quiet>
      )}
    </div>
  );
}
