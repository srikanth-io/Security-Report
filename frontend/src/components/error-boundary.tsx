import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ui } from '@vapt/content';
import { ErrorState } from './page';

/**
 * Keeps one broken screen from blanking the whole app: shows the standard
 * error state with a retry in its place, with the navigation still usable.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="py-8">
        <ErrorState message={ui.common.state.crashed} onRetry={() => this.setState({ failed: false })} />
      </div>
    );
  }
}
