import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  eligibleToken,
  formatEtherValue,
  traitKey,
  getSafeLatestActivityTimestamp,
  parseDate,
} from '../scripts/utils/Aux.ts';

test('token metadata keys preserve byte boundaries', () => {
  assert.deepEqual([1n, 16n, 256n].map(traitKey), ['0x01', '0x10', '0x0100']);
});
test('truncate only for display and never round up', () => {
  assert.equal(formatEtherValue(999999999999999999n), '0.999');
  assert.equal(formatEtherValue(1n), '< 0.001');
  assert.equal(formatEtherValue(10000000000000000000000n), '10000.000');
});
test('oldest eligible token, threshold and empty wallet', () => {
  const tokens = [
    { tokenId: 1n, ownershipStartTimestamp: 51n },
    { tokenId: 2n, ownershipStartTimestamp: 50n },
  ];
  assert.equal(eligibleToken(tokens, 100, 150), undefined);
  assert.equal(eligibleToken(tokens, 100, 151), 2);
  assert.equal(getSafeLatestActivityTimestamp(0n, tokens), 50);
  assert.equal(getSafeLatestActivityTimestamp(71n, tokens), 71);
  assert.equal(getSafeLatestActivityTimestamp(0n, []), 0);
  assert.equal(parseDate(0), '1970-1-1 00:00 UTC');
});
