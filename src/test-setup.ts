import '@testing-library/jest-dom';
import { beforeEach } from 'vitest';
import { resetFlashcardDbForTests } from './lib/db/flashcardDb';

beforeEach(async () => {
  await resetFlashcardDbForTests();
});

if (
  typeof window !== 'undefined' &&
  typeof window.PointerEvent === 'undefined'
) {
  Object.defineProperty(window, 'PointerEvent', {
    value: window.MouseEvent,
    configurable: true,
    writable: true,
  });
}

if (
  typeof globalThis.localStorage === 'undefined' ||
  typeof globalThis.localStorage?.getItem !== 'function'
) {
  const store = new Map<string, string>();
  const memoryStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };

  Object.defineProperty(globalThis, 'localStorage', {
    value: memoryStorage,
    configurable: true,
    writable: true,
  });
  if (typeof window !== 'undefined') {
    Object.defineProperty(window, 'localStorage', {
      value: memoryStorage,
      configurable: true,
      writable: true,
    });
  }
}
