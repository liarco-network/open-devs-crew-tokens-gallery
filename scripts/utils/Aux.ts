export interface TokenData {
  tokenId: bigint;
  ownerAddress: string;
  ownershipStartTimestamp: bigint;
  tokenBalance: bigint;
  ownerLatestActivityTimestamp: bigint;
}

export function parseDateWithoutTime(timestamp: bigint | number) {
  const d = new Date(Number(timestamp) * 1000);
  return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`;
}

export function parseDate(timestamp: bigint | number) {
  const time = new Date(Number(timestamp) * 1000).toISOString().slice(11, 16);
  return parseDateWithoutTime(timestamp) + ' ' + time + ' UTC';
}

export function getSafeLatestActivityTimestamp(latest: bigint, tokens: TokenData[]) {
  if (latest !== 0n) return Number(latest);
  return tokens.reduce(
    (oldest, t) => Math.min(oldest, Number(t.ownershipStartTimestamp)),
    Number(tokens[0]?.ownershipStartTimestamp ?? 0n),
  );
}

export function formatEtherValue(wei: bigint) {
  const milli = wei / 10n ** 15n;
  if (milli === 0n) return '< 0.001';
  return `${milli / 1000n}.${String(milli % 1000n).padStart(3, '0')}`;
}

export function eligibleToken(tokens: TokenData[], threshold: number, now: number) {
  let oldest: TokenData | undefined;
  for (const token of tokens) {
    if (
      Number(token.ownershipStartTimestamp) + threshold < now &&
      (!oldest || token.ownershipStartTimestamp < oldest.ownershipStartTimestamp)
    )
      oldest = token;
  }
  return oldest && Number(oldest.tokenId);
}

// The metadata index uses even-length, byte-aligned hexadecimal IDs.
export function traitKey(id: bigint) {
  const hex = id.toString(16);
  return '0x' + (hex.length % 2 ? '0' : '') + hex;
}
