import '@testing-library/jest-dom/vitest';

// jsdom has no canvas; the particle layer copes with that, so skip the noisy warning.
HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;

// Screens arrive separately in the browser. Tests have them from the start.
const { loadScreens } = await import('../App');
await loadScreens();
