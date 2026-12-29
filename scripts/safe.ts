import SafeAppsSDK from '@safe-global/safe-apps-sdk';
import { getAddress, isHash, type Hex, type Address } from 'viem';

const sdk = new SafeAppsSDK({ allowedDomains: [/^https:\/\/app\.safe\.global$/] });

async function read<T>(request: Promise<T>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Safe did not respond')), 12000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function getSafe() {
  const info = await read(sdk.safe.getInfo());
  const address = getAddress(info.safeAddress);
  const key = [address, info.chainId, info.threshold, info.isReadOnly].join(':');
  async function verify(write: boolean) {
    if (info.chainId !== 1 || (write && info.isReadOnly) || (await getSafe()).key !== key)
      throw new Error('Check the active Safe and network.');
  }
  async function propose(to: Address, data: Hex, signal: AbortSignal, beforeSend: () => void) {
    await verify(true);
    const result = await read(sdk.eth.call([{ from: address, to, data, value: '0x0' }, 'latest']));
    if (result !== '0x') throw new Error('Unexpected simulation result.');
    await verify(true);
    signal.throwIfAborted();
    beforeSend();
    const { safeTxHash } = await sdk.txs.send({ txs: [{ to, data, value: '0' }] });
    if (!isHash(safeTxHash)) throw new Error('Cannot verify proposal.');
    return safeTxHash;
  }
  async function status(id: Hex) {
    await verify(false);
    const tx = await read(sdk.txs.getBySafeTxHash(id));
    const details = tx.detailedExecutionInfo;
    if (
      getAddress(tx.safeAddress) !== address ||
      !details ||
      !('safeTxHash' in details) ||
      details.safeTxHash.toLowerCase() !== id.toLowerCase()
    )
      throw new Error('Unknown Safe transaction.');
    if (tx.txStatus === 'CANCELLED' || tx.txStatus === 'FAILED') return null;
    if (tx.txStatus === 'SUCCESS' && tx.txHash && isHash(tx.txHash)) return tx.txHash;
  }
  return { key, address, chainId: info.chainId, readOnly: info.isReadOnly, propose, status };
}
export type SafeSession = Awaited<ReturnType<typeof getSafe>>;
