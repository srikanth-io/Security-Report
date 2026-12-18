import { MathLoader } from '../math-loader';

// The one loading indicator in the product: the spiral loader, at a size
// chosen by context. Use it instead of any other spinner.
export function Spinner({ size = 20, label }: { size?: number; label?: string }) {
  return <MathLoader size={size} label={label} />;
}
