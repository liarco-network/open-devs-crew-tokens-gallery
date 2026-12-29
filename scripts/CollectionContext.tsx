import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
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
  const { address, safe, wrongChain } = useWallet();
  const account = wrongChain ? undefined : address;
  const [revision, reload] = useState(0);
  const [selected, setSelected] = useState<number[]>([]);
  const { state, failed } = usePolling(publicSnapshot, revision);
  const readWallet = useCallback(() => (account ? walletSnapshot(account) : undefined), [account]);
  const wallet = usePolling(readWallet, revision);
  const { data: metadata, retryMetadata } = useMetadata(state?.total);
  const onConfirmed = useCallback((action: Action) => {
    if (action.kind === 'withdraw') setSelected((ids) => ids.filter((id) => !action.ids.includes(id)));
    reload((n) => n + 1);
  }, []);
  const { send, progress, error, confirmed, reset, withdrawing, syncing, tracking } = useTransaction(
    account,
    safe,
    wallet.current ? wallet.state?.latest : undefined,
    onConfirmed,
  );
  const tokens = account
    ? state?.tokens.filter((t) => t.ownerAddress.toLowerCase() === account.toLowerCase())
    : undefined;
  const eligible = new Set(tokens?.filter((t) => t.tokenBalance > 0n).map((t) => Number(t.tokenId)));
  const selectedTokens = selected.filter((id) => eligible.has(id));
  const holder =
    wallet.state && tokens ? eligibleToken(tokens, wallet.state.holding, Date.now() / 1000) : undefined;

  const canWrite =
    !!account &&
    !!state &&
    !!wallet.state &&
    wallet.current &&
    !failed &&
    !wallet.failed &&
    !safe?.readOnly &&
    !progress;
  return {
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

export function TransactionStatus() {
  const { tracking } = useCollectionContext();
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
  return (
    <Context.Provider value={value}>
      {value.failed && <p role="alert">Cannot refresh Ethereum data. Retrying…</p>}
      {(value.walletFailed || value.syncing) && (
        <div className="text-center p-2" role="status">
          {value.walletFailed ? 'Wallet data unavailable. Retrying…' : 'Confirmed. Updating wallet data…'}{' '}
          <button className="button" onClick={value.retryWallet}>
            Retry wallet data
          </button>
        </div>
      )}
      {!value.withdrawData.withdrawLoading && <TransactionStatus />}
      {children}
    </Context.Provider>
  );
}

export function CollectionProvider({ children }: { children: ReactNode }) {
  const { address, safe, wrongChain } = useWallet();
  return <Session key={safe?.key ?? String(address) + wrongChain}>{children}</Session>;
}
