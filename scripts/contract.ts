import {
  walletActions,
  createPublicClient,
  encodeFunctionData,
  http,
  type Abi,
  type Address,
  type Hash,
} from 'viem';
import { mainnet } from 'viem/chains';
import { getConnectorClient, getConnection } from '@wagmi/core';
import { config, rpc } from './Wallet';
import raw from '../assets/contractAbi.json';
import type { TokenData } from './utils/Aux';
import type { SafeSession } from './safe';

const address = '0x5BfBf78d81CD7d255dFA44d9f568375131361775' as const;
const abi = raw as Abi;
const client = createPublicClient({ chain: mainnet, transport: http(rpc) });
export async function snapshot(account?: Address) {
  const read = (functionName: string, args: unknown[] = []) =>
    client.readContract({ address, abi, functionName, args });
  const [total, inactivity, holding, latest] = (await Promise.all([
    read('totalSupply'),
    read('ADDRESS_INACTIVITY_TIME_FRAME'),
    read('DIAMOND_HANDS_HOLDER_TIME_FRAME'),
    account ? read('getLatestWithdrawalTimestamp', [account]) : undefined,
  ])) as [bigint, bigint, bigint, bigint | undefined];
  const tokens = total ? ((await read('getTokensDataInRange', [1n, total])) as TokenData[]) : [];
  return { total, tokens, inactivity: Number(inactivity), holding: Number(holding), latest };
}

export type Action = { kind: 'withdraw'; holder: number; ids: number[] } | { kind: 'refresh' };
export async function execute(
  action: Action,
  account: Address,
  safe: SafeSession | undefined,
  signal: AbortSignal,
  progress: (message: string) => void,
) {
  const data =
    action.kind === 'withdraw'
      ? encodeFunctionData({
          abi,
          functionName: 'withdraw',
          args: [BigInt(action.holder), action.ids.map(BigInt)],
        })
      : encodeFunctionData({ abi, functionName: 'refreshLatestWithdrawalTimestamp' });
  let hash: Hash | undefined;
  if (safe) {
    signal.throwIfAborted();
    const proposal = await safe.propose(address, data, signal);
    progress('Safe proposal submitted. Waiting for approval and execution…');
    while (!hash) {
      signal.throwIfAborted();
      hash = await safe.status(proposal);
      if (!hash) await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  } else {
    const wallet = (await getConnectorClient(config, { chainId: 1, account })).extend(walletActions);
    const tx = { account, to: address, data, value: 0n };
    const simulation = await client.call(tx);
    if (simulation.data && simulation.data !== '0x') throw new Error('Unexpected simulation response');
    const current = getConnection(config);
    if (
      current.address?.toLowerCase() !== account.toLowerCase() ||
      current.chainId !== 1 ||
      (await wallet.request({ method: 'eth_chainId' }).then(Number)) !== 1
    )
      throw new Error('Wallet changed');
    signal.throwIfAborted();
    hash = await wallet.sendTransaction({ ...tx, chain: mainnet });
  }
  signal.throwIfAborted();
  progress('Submitted. Waiting for confirmation…');
  let expected = hash;
  const receipt = await client.waitForTransactionReceipt({
    hash,
    signal,
    timeout: 180000,
    onReplaced({ reason, transactionReceipt }) {
      if (reason === 'repriced') expected = transactionReceipt.transactionHash;
    },
  });
  if (receipt.transactionHash.toLowerCase() !== expected.toLowerCase() || receipt.status !== 'success')
    throw new Error('Not confirmed');
  return receipt.transactionHash;
}
