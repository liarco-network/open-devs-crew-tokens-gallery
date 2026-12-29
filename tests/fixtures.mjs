import { decodeFunctionData, encodeFunctionResult } from 'viem';
import abi from '../assets/contractAbi.json' with { type: 'json' };
export const account = '0x1111111111111111111111111111111111111111';
export const now = 1798502400;
const day = 86400;
const tokens = Array.from({ length: 16 }, (_, i) => ({
  tokenId: BigInt(i + 1),
  ownerAddress: i < 6 ? account : '0x2222222222222222222222222222222222222222',
  ownershipStartTimestamp: BigInt(now - (200 - i * 10) * day),
  tokenBalance: BigInt(i) * 10n ** 16n,
  ownerLatestActivityTimestamp: 0n,
}));
const metadata = {
  traitsData: [{ name: 'Background', values: ['Ocean', 'Sunset'] }],
  tokensData: Object.fromEntries(
    tokens.map(({ tokenId }, i) => [
      '0x' + tokenId.toString(16).padStart(2, '0'),
      { openRarity: { rank: i + 5, score: 1 }, traits: [i % 2] },
    ]),
  ),
};

export function rpc({ method, params }, expiring) {
  if (method === 'eth_getTransactionReceipt')
    return {
      status: params[0].endsWith('bb') ? '0x0' : '0x1',
      transactionHash: params[0],
      transactionIndex: '0x0',
      blockHash: '0x' + '01'.repeat(32),
      blockNumber: '0x123',
      logs: [],
      gasUsed: '0x100',
      cumulativeGasUsed: '0x100',
      effectiveGasPrice: '0x1',
      type: '0x2',
      from: account,
      to: '0x5bfbf78d81cd7d255dfa44d9f568375131361775',
    };
  if (method === 'eth_call') {
    if (params[0].to?.toLowerCase() !== '0x5bfbf78d81cd7d255dfa44d9f568375131361775')
      return '0x' + '0'.repeat(64);
    const { functionName } = decodeFunctionData({ abi, data: params[0].data });
    const result = {
      totalSupply: BigInt(tokens.length),
      getTokensDataInRange: tokens,
      getLatestWithdrawalTimestamp: BigInt(now - (expiring ? 710 : 100) * day),
      ADDRESS_INACTIVITY_TIME_FRAME: 730n * 86400n,
      DIAMOND_HANDS_HOLDER_TIME_FRAME: 90n * 86400n,
    }[functionName];
    return result === undefined ? '0x' : encodeFunctionResult({ abi, functionName, result });
  }
  return (
    {
      eth_chainId: '0x1',
      net_version: '1',
      eth_blockNumber: '0x123',
      eth_getBalance: '0x0',
      eth_getCode: '0x',
      eth_estimateGas: '0x12345',
      eth_gasPrice: '0x1',
    }[method] ?? null
  );
}

export async function mock(page, expiring = false) {
  await page.clock.install({ time: new Date(now * 1000) });
  await page.route('**/*', async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.origin === (process.env.TEST_ORIGIN ?? 'http://127.0.0.1:4173')) return route.continue();
    if (url.hostname === 'cdn.opendevs.io') {
      if (url.pathname.endsWith('.json'))
        return route.fulfill({ json: metadata, headers: { 'access-control-allow-origin': '*' } });
      const id = parseInt(url.pathname.split('/').pop());
      return route.fulfill({
        contentType: 'image/svg+xml',
        body: `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="hsl(${id * 40},55%,70%)"/><circle cx="150" cy="150" r="95" fill="#ffffff66"/><text x="150" y="175" font-size="75" text-anchor="middle">${id}</text></svg>`,
      });
    }
    if (url.hostname === 'ethereum-rpc.publicnode.com') {
      const input = req.postDataJSON();
      const reply = (q) => ({ id: q.id, jsonrpc: '2.0', result: rpc(q, expiring) });
      return route.fulfill({
        json: Array.isArray(input) ? input.map(reply) : reply(input),
        headers: { 'access-control-allow-origin': '*' },
      });
    }
    return route.abort();
  });
}
