// Tracks how many API requests are in flight, so one global loader can show
// while any request is pending and hide when the last one settles.

type Listener = () => void;

let pending = 0;
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach((l) => l());
}

export function trackRequest<T>(work: Promise<T>): Promise<T> {
  pending += 1;
  emit();
  return work.finally(() => {
    pending -= 1;
    emit();
  });
}

export function subscribeActivity(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPendingRequests(): number {
  return pending;
}
