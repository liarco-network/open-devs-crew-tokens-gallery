import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useWallet } from './Wallet';
import { publicSnapshot, walletSnapshot, type Action } from './contract';
import { eligibleToken } from './utils/Aux';
import { useMetadata } from './useMetadata';
import { useTransaction } from './useTransaction';

function usePolling<T>(read: () => Promise<T> | undefined, revision: number) {
  const [result, setResult] = useState<{ state: T | undefined; revision: number }>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function update() {
      try {
        const next = await read();
        if (!stopped) {
          setResult({ state: next, revision });
          setFailed(false);
        }
      } catch {
        if (!stopped) setFailed(true);
      } finally {
        if (!stopped) timer = setTimeout(update, 12000);
      }
    }
    void update();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [read, revision, attempt]);

  return {
    state: result?.state,
    current: result?.revision === revision,
    failed,
    retry: () => retry((n) => n + 1),
  };
}
function useCollection() {
  const { address, safe, wrongChain, safeUnavailable, connector } = useWallet();
  const account = wrongChain ? undefined : address;
  const [revision, reload] = useState(0);
  const [selected, setSelected] = useState<number[]>([]);
  const { state, failed, current: publicCurrent } = usePolling(publicSnapshot, revision);
  const readWallet = useCallback(() => (account ? walletSnapshot(account) : undefined), [account]);
  const wallet = usePolling(readWallet, revision);
  const { data: metadata, retryMetadata } = useMetadata(state?.total);
  const onConfirmed = useCallback((action: Action) => {
    if (action.kind === 'withdraw') setSelected((ids) => ids.filter((id) => !action.ids.includes(id)));
    reload((n) => n + 1);
  }, []);
  const {
    send,
    progress,
    error,
    confirmed,
    reset,
    withdrawing,
    syncing,
    tracking,
    reconcile,
    unresolvedAction,
  } = useTransaction(
    account,
    safe,
    wallet.current ? wallet.state?.latest : undefined,
    onConfirmed,
    connector,
  );
  const tokens = useMemo(
    () =>
      account
        ? state?.tokens.filter((t) => t.ownerAddress.toLowerCase() === account.toLowerCase())
        : undefined,
    [account, state],
  );
  const eligible = useMemo(
    () => new Set(tokens?.filter((t) => t.tokenBalance > 0n).map((t) => Number(t.tokenId))),
    [tokens],
  );
  // Only successful snapshots replace tokens. A failed poll or search never prunes selection.
  useEffect(() => {
    if (tokens)
      setSelected((ids) =>
        ids.every((id) => eligible.has(id)) ? ids : ids.filter((id) => eligible.has(id)),
      );
  }, [tokens, eligible]);
  const selectedTokens = selected.filter((id) => eligible.has(id));
  const holder =
    wallet.state && tokens ? eligibleToken(tokens, wallet.state.holding, Date.now() / 1000) : undefined;

  const canWrite =
    !!account &&
    !!state &&
    !!wallet.state &&
    publicCurrent &&
    wallet.current &&
    !failed &&
    !wallet.failed &&
    !safeUnavailable &&
    !safe?.readOnly &&
    !progress;
  return {
    unresolvedAction,
    reconcile,
    safeUnavailable,
    tracking,
    syncing,
    walletFailed: wallet.failed,
    retryWallet: wallet.retry,
    retryMetadata,
    failed,
    canWrite,
    progress,
    error,
    userWallet: {
      address: account,
      tokensData: tokens,
      selectedTokens,
      diamondHolderToken: holder,
      latestWithdrawTimestamp: wallet.state?.latest,
    },
    handleSelectedToken: (id: number) =>
      setSelected((ids) => (ids.includes(id) ? ids.filter((n) => n !== id) : [...ids, id])),
    setAllSelectedTokens: (all: boolean) => setSelected(all ? [...eligible] : []),
    withdrawData: {
      withdraw: () =>
        canWrite &&
        holder &&
        selectedTokens.length &&
        void send({ kind: 'withdraw', holder, ids: selectedTokens }),
      reset,
      withdrawLoading: withdrawing && !!progress,
      withdrawSuccess: !!confirmed,
      withdrawTransactionHash: confirmed,
    },
    refresh: () => canWrite && void send({ kind: 'refresh' }),
    addressInactivityTimeFrame: wallet.state?.inactivity,
    diamondHandsTimeFrame: wallet.state?.holding,
    tokensData: state?.tokens,
    traitsData: metadata?.traitsData,
    tokensTraitData: metadata?.tokensData,
  };
}

const Context = createContext<ReturnType<typeof useCollection> | null>(null);
export const useCollectionContext = () => useContext(Context)!;

export function TransactionStatus({ onResolved }: { onResolved?: () => void } = {}) {
  const { safe } = useWallet();
  const { tracking, reconcile, safeUnavailable, unresolvedAction, userWallet } = useCollectionContext();
  if (reconcile && unresolvedAction)
    return (
      <div className="flex flex-col items-center gap-2 text-center p-2">
        <p className="break-all">
          {unresolvedAction.kind === 'refresh'
            ? 'Inactivity refresh'
            : 'Withdrawal for tokens ' + unresolvedAction.ids.map((id) => '#' + id).join(', ')}{' '}
          · {safe ? 'Safe' : 'Wallet'} {userWallet.address}
        </p>
        <p role="alert">
          {safe
            ? 'Check Safe history and the transaction queue. If the proposal is pending, wait. Do not send it again.'
            : 'Check your wallet history and Etherscan on Ethereum Mainnet. If a request or transaction is pending, wait. Do not send it again.'}
        </p>
        <button
          className="button min-h-12 !h-auto"
          disabled={safeUnavailable}
          onClick={() => {
            reconcile(false);
            onResolved?.();
          }}
        >
          {safe
            ? 'I verified no execution or pending proposal'
            : 'I verified no successful or pending transaction'}
        </button>
        <button
          className="button min-h-12 !h-auto"
          disabled={safeUnavailable}
          onClick={() => {
            reconcile(true);
            onResolved?.();
          }}
        >
          I verified successful execution
        </button>
      </div>
    );
  if (!tracking) return null;
  return (
    <div className="text-center break-all p-2">
      <code>{tracking.id}</code>
      {tracking.unknown && (
        <p role="status">
          Status unavailable. Retrying…{' '}
          <button className="button" onClick={tracking.retry}>
            Check status
          </button>
        </p>
      )}
    </div>
  );
}
function Session({ children }: { children: ReactNode }) {
  const value = useCollection();
  const { safe, wrongChain } = useWallet();
  return (
    <Context.Provider value={value}>
      {value.safeUnavailable && (
        <p role="status">Safe connection interrupted. Retrying… Actions are paused.</p>
      )}
      {safe?.readOnly && !wrongChain && !value.safeUnavailable && (
        <p role="status" className="safe-read-only">
          Read-only access. In Safe, connect a wallet that can propose transactions for this account.
        </p>
      )}
      {value.failed && <p role="alert">Cannot refresh Ethereum data. Retrying…</p>}
      {(value.walletFailed || value.syncing) && (
        <div className="text-center p-2" role="status">
          {value.walletFailed ? 'Wallet data unavailable. Retrying…' : 'Confirmed. Updating wallet data…'}{' '}
          <button className="button" onClick={value.retryWallet}>
            Retry wallet data
          </button>
        </div>
      )}
      {(!value.withdrawData.withdrawLoading || !location.pathname.startsWith('/wallet')) && (
        <TransactionStatus />
      )}
      {children}
    </Context.Provider>
  );
}

export function CollectionProvider({ children }: { children: ReactNode }) {
  const { address, safe, wrongChain } = useWallet();
  return <Session key={safe?.key ?? String(address) + wrongChain}>{children}</Session>;
}
