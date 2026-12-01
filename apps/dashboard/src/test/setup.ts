import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// vitest runs without `globals: true`, so Testing Library cannot register its
// own cleanup. Unmount every rendered tree after each test so global
// listeners (keyboard shortcuts, intervals) never leak between tests.
afterEach(() => {
  cleanup();
});
