import { useSyncExternalStore, type ReactNode } from 'react';

// A tab can put one small action in the shared header (left of the avatar), e.g. Train's "More options" button.
let action: ReactNode = null;
const listeners = new Set<() => void>();

export function setHeaderAction(node: ReactNode) {
  action = node;
  listeners.forEach((l) => l());
}

export function useHeaderAction(): ReactNode {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => action,
  );
}
