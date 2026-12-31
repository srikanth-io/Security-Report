import * as React from 'react';
import { cn } from '../../lib/utils';
import type { SceneProps } from './scene-canvas';

const SceneCanvas = React.lazy(() => import('./scene-canvas'));

let supported: boolean | undefined;
/** Checked once with a throwaway canvas, so a machine without WebGL just shows no scene. */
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

/** A scene that fails (lost driver, blocked download) must not take the page with it. */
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
 * An interactive 3D scene. It is a picture of data that is also on the page as
 * text and links, so it is hidden from screen readers and the keyboard. Every
 * `kind` is used on one screen only. three.js is downloaded only when the
 * first scene is shown.
 */
export function Scene3D({ className, ...props }: SceneProps & { className?: string }) {
  return (
    <div aria-hidden="true" className={cn('relative overflow-hidden', className)}>
      {hasWebGL() && (
        <Quiet>
          <React.Suspense fallback={null}>
            <SceneCanvas {...props} />
          </React.Suspense>
        </Quiet>
      )}
    </div>
  );
}
