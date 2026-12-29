import {
  walletActions,
  isHash,
  createPublicClient,
  encodeFunctionData,
  http,
  type Abi,
  type Address,
  type Hash,
} from 'viem';
import { mainnet } from 'viem/chains';
import { getConnectorClient, getConnections, type Connector } from '@wagmi/core';
import { config, rpc } from './Wallet';
import raw from '../assets/contractAbi.json';
import type { TokenData } from './utils/Aux';
import type { SafeSession } from './safe';

const address = '0x5BfBf78d81CD7d255dFA44d9f568375131361775' as const;
const abi = raw as Abi;
const client = createPublicClient({ chain: mainnet, transport: http(rpc) });
const read = (functionName: string, args: unknown[] = []) =>
  client.readContract({ address, abi, functionName, args });

export async function publicSnapshot() {
  const total = (await read('totalSupply')) as bigint;
  const tokens = total ? ((await read('getTokensDataInRange', [1n, total])) as TokenData[]) : [];
  return { total, tokens };
}

export async function walletSnapshot(account: Address) {
  const [inactivity, holding, latest] = (await Promise.all([
    read('ADDRESS_INACTIVITY_TIME_FRAME'),
    read('DIAMOND_HANDS_HOLDER_TIME_FRAME'),
    read('getLatestWithdrawalTimestamp', [account]),
  ])) as bigint[];
  return { inactivity: Number(inactivity), holding: Number(holding), latest };
}

export type Action = { kind: 'withdraw'; holder: number; ids: number[] } | { kind: 'refresh' };
export async function submit(
  action: Action,
  account: Address,
  safe: SafeSession | undefined,
  signal: AbortSignal,
  beforeSend: () => void,
  connector?: Connector,
) {
  const data =
    action.kind === 'withdraw'
      ? encodeFunctionData({
          abi,
          functionName: 'withdraw',
          args: [BigInt(action.holder), action.ids.map(BigInt)],
        })
      : encodeFunctionData({ abi, functionName: 'refreshLatestWithdrawalTimestamp' });
  signal.throwIfAborted();
  if (safe) return { proposal: await safe.propose(address, data, signal, beforeSend) } as const;
  if (!connector) throw new Error('Missing wallet');
  const wallet = (await getConnectorClient(config, { connector, chainId: 1, account })).extend(walletActions);
  const tx = { account, to: address, data, value: 0n };
  const simulation = await client.call(tx);
  if (simulation.data && simulation.data !== '0x') throw new Error('Unexpected simulation response');
  const current = getConnections(config).find((item) => item.connector.uid === connector.uid);
  if (
    current?.accounts[0]?.toLowerCase() !== account.toLowerCase() ||
    current.chainId !== 1 ||
    (await wallet.request({ method: 'eth_chainId' }).then(Number)) !== 1
  )
    throw new Error('Wallet changed');
  signal.throwIfAborted();
  beforeSend();
  const hash = await wallet.sendTransaction({ ...tx, chain: mainnet });
  if (!isHash(hash)) throw new Error('Missing transaction hash');
  return { hash } as const;
}

export async function confirm(hash: Hash, signal: AbortSignal) {
  let expected = hash;
  const receipt = await client.waitForTransactionReceipt({
    hash,
    signal,
    timeout: 180000,
    onReplaced({ reason, transactionReceipt }) {
      if (reason === 'repriced') expected = transactionReceipt.transactionHash;
    },
  });
  if (receipt.transactionHash.toLowerCase() !== expected.toLowerCase() || receipt.status === 'reverted')
    return null;
  if (receipt.status !== 'success') throw new Error('Unknown receipt status');
  return receipt.transactionHash;
}
