// Vitest setup for buyer-web (jsdom). Vitest globals are off, so Testing Library cannot clean up by itself.
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(cleanup);
