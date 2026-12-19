import test from 'node:test';
import { TEST_CASES } from './suite-core.mjs';

for (const tc of TEST_CASES) {
  test(tc.name, tc.fn);
}
