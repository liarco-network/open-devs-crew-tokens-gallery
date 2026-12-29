import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from 'react-toastify';
import { useWallet } from './Wallet';
import { execute, snapshot, type Action } from './contract';
import { eligibleToken } from './utils/Aux';

interface Metadata {
  traitsData: { name: string; values: string[] }[];
  tokensData: Record<string, { openRarity: { rank: number; score: number }; traits: number[] }>;
}

function useMetadata(total?: bigint) {
  const [data, setData] = useState<Metadata>();
  useEffect(() => {
    if (!total) return;
    const key = 'token_general_data';
    const controller = new AbortController();
    try {
      const previous = JSON.parse(localStorage.getItem(key) || 'null');
      if (
        previous?.traitsData &&
        previous.tokensData &&
        BigInt(Object.keys(previous.tokensData).length) === total
      ) {
        setData(previous);
        return;
      }
    } catch {
      /* Storage is optional. */
    }
    fetch('https://cdn.opendevs.io/data/public/general.json', { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : undefined))
      .then((result) => {
        if (!Array.isArray(result?.traitsData) || !result.tokensData || controller.signal.aborted) return;
        setData(result);
        try {
          localStorage.setItem(key, JSON.stringify(result));
        } catch {
          /* Quota or private mode. */
        }
      })
      .catch(() => {
        /* Keep on-chain data visible when the CDN is down. */
      });
    return () => controller.abort();
  }, [total]);
  return data;
}

function useCollection() {
  const { address, safe, wrongChain } = useWallet();
  const account = wrongChain ? undefined : address;
  const [state, setState] = useState<Awaited<ReturnType<typeof snapshot>>>();
  const [failed, setFailed] = useState(false);
  const [revision, reload] = useState(0);
  const [selected, setSelected] = useState<number[]>([]);
  const [progress, setProgress] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState<string>();
  const pending = useRef<AbortController>();
  const metadata = useMetadata(state?.total);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function update() {
      try {
        const next = await snapshot(account);
        if (!stopped) {
          setState(next);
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
  }, [account, revision]);
  useEffect(() => () => pending.current?.abort(), []);

  const tokens = account
    ? state?.tokens.filter((t) => t.ownerAddress.toLowerCase() === account.toLowerCase())
    : undefined;
  const eligible = new Set(tokens?.filter((t) => t.tokenBalance > 0n).map((t) => Number(t.tokenId)));
  const selectedTokens = selected.filter((id) => eligible.has(id));
  const holder = state && tokens ? eligibleToken(tokens, state.holding, Date.now() / 1000) : undefined;
  const canWrite = !!account && !failed && !safe?.readOnly && !progress;
  async function send(action: Action) {
    if (!canWrite || !account || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setError('');
    setWithdrawing(action.kind === 'withdraw');
    setProgress('Check your wallet…');
    try {
      const hash = await execute(action, account, safe, controller.signal, setProgress);
      if (controller.signal.aborted) return;
      if (action.kind === 'withdraw') {
        setConfirmed(hash);
        setSelected([]);
      } else toast.success('Your inactivity period has been reset successfully!');
      reload((n) => n + 1);
    } catch {
      if (!controller.signal.aborted) {
        const warning = 'Not confirmed. Check your wallet or Safe history before retrying.';
        if (action.kind === 'withdraw') setError(warning);
        else toast.error(warning);
      }
    } finally {
      pending.current = undefined;
      setProgress('');
    }
  }
  return {
    failed,
    canWrite,
    progress,
    error,
    userWallet: {
      address: account,
      tokensData: tokens,
      selectedTokens,
      diamondHolderToken: holder,
      latestWithdrawTimestamp: state?.latest,
    },
    handleSelectedToken: (id: number) =>
      setSelected((ids) => (ids.includes(id) ? ids.filter((n) => n !== id) : [...ids, id])),
    setAllSelectedTokens: (all: boolean) => setSelected(all ? [...eligible] : []),
    withdrawData: {
      withdraw: () =>
        holder && selectedTokens.length && void send({ kind: 'withdraw', holder, ids: selectedTokens }),
      reset: () => {
        setError('');
        setConfirmed(undefined);
      },
      withdrawLoading: withdrawing && !!progress,
      withdrawSuccess: !!confirmed,
      withdrawTransactionHash: confirmed,
    },
    refresh: () => void send({ kind: 'refresh' }),
    addressInactivityTimeFrame: state?.inactivity,
    diamondHandsTimeFrame: state?.holding,
    tokensData: state?.tokens,
    traitsData: metadata?.traitsData,
    tokensTraitData: metadata?.tokensData,
  };
}

const Context = createContext<ReturnType<typeof useCollection> | null>(null);
export const useCollectionContext = () => useContext(Context)!;

function Session({ children }: { children: ReactNode }) {
  const value = useCollection();
  return (
    <Context.Provider value={value}>
      {value.failed && <p role="alert">Cannot refresh Ethereum data. Retrying…</p>}
      {children}
    </Context.Provider>
  );
}

export function CollectionProvider({ children }: { children: ReactNode }) {
  const { address, safe, wrongChain } = useWallet();
  return <Session key={safe?.key ?? String(address) + wrongChain}>{children}</Session>;
}
