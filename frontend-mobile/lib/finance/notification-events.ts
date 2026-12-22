type Listener = () => void;

const listeners = new Set<Listener>();

export function notifyNotificationsChanged(): void {
  listeners.forEach((listener) => listener());
}

export function subscribeNotificationsChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
