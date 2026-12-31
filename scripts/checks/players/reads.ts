// What a screen that follows a player shows now: calls its hook (useAmbient, useLocalLibrary…) outside a page, with a
// stand-in for the part of React that reads the store.
import * as React from "react";

const inside = (React as unknown as Record<string, { H: unknown }>)
  .__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;

export function reads<T>(hook: () => T): T {
  const before = inside.H;
  inside.H = { useSyncExternalStore: (_: unknown, get: () => T) => get() };
  try {
    return hook();
  } finally {
    inside.H = before;
  }
}
