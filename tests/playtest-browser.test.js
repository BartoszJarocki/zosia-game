import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { browserPath } from '../tools/playtest/browser.mjs';

test('CHROME that names a folder is refused, with the path and CHROME in the message', () => {
  process.env.CHROME = tmpdir();
  assert.throws(browserPath, (e) => e.message.startsWith(`No browser at "${tmpdir()}". Set CHROME`));
});
