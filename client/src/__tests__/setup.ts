import '@testing-library/react';

// jsdom has no ResizeObserver, which Radix's checkbox measures itself with.
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}
