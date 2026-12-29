import { useRef, useEffect, useState, useSyncExternalStore } from 'react';
import { BaseError, UserRejectedRequestError, isHash, type Address, type Hash } from 'viem';
import { toast } from 'react-toastify';
import { submit, confirm, type Action } from './contract';
import type { Connector } from '@wagmi/core';
import type { SafeSession } from './safe';

type Operation = { action: Action; previous: string } & (
  | { phase: 'signing' | 'requesting' | 'unresolved' }
  | { phase: 'proposal' | 'receipt'; id: Hash }
  | { phase: 'sync'; id?: Hash }
);
function restore(key: string, fallback?: Operation): Operation | undefined {
  try {
    const op = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (!op?.action || typeof op.previous !== 'string' || !/^\d+$/.test(op.previous)) return;
    const safeKey = key.startsWith('gallery:1:safe:');
    const validHash = typeof op.id === 'string' && isHash(op.id);
    if (op.phase === 'sync') {
      if (op.action.kind !== 'refresh' || (!validHash && op.id !== undefined)) return;
    } else if (
      op.phase !== 'unresolved' &&
      (!validHash || !(op.phase === 'receipt' || (safeKey && op.phase === 'proposal')))
    )
      return;
    if (
      op.action.kind === 'refresh' ||
      (op.action.kind === 'withdraw' &&
        op.phase !== 'sync' &&
        Array.isArray(op.action.ids) &&
        op.action.ids.every(Number.isSafeInteger))
    )
      return op;
  } catch {
    return fallback;
  }
}

// A suspended document can no longer rely on receiving the provider's response.
function snapshot(op?: Operation): Operation | undefined {
  if (op?.phase === 'signing') return;
  return op?.phase === 'requesting' ? { ...op, phase: 'unresolved' } : op;
}

function createStore(key: string, previous?: Operation, memoryOnly = false) {
  let current = restore(key, previous) ?? (memoryOnly ? previous : undefined);
  let retired = false;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    retire() {
      retired = true;
    },
    get retired() {
      return retired;
    },
    resume() {
      return createStore(key, snapshot(current), memoryOnly);
    },
    set(op?: Operation) {
      // A late provider response must not overwrite a newer document's reconciliation.
      if (retired) return;
      current = op;
      try {
        if (!op) sessionStorage.removeItem(key);
        else if (op.phase !== 'signing') {
          sessionStorage.setItem(key, JSON.stringify(snapshot(op)));
        }
        memoryOnly = false;
      } catch {
        memoryOnly = true;
      }
      listeners.forEach((fn) => fn());
    },
  };
}
const stores = new Map<string, ReturnType<typeof createStore>>();
export function suspendTransactions() {
  for (const store of stores.values()) store.retire();
}

function storeFor(key: string) {
  const store = stores.get(key);
  if (store && !store.retired) return store;
  const next = store ? store.resume() : createStore(key);
  stores.set(key, next);
  return next;
}

const messages = {
  signing: 'Check your wallet…',
  requesting: 'Check your wallet…',
  unresolved: 'Wallet transaction status unknown',
  proposal: 'Safe proposal submitted. Waiting for execution…',
  receipt: 'Submitted. Waiting for confirmation…',
  sync: 'Confirmed. Updating wallet data…',
};
export function useTransaction(
  account: Address | undefined,
  safe: SafeSession | undefined,
  latest: bigint | undefined,
  onConfirmed: (action: Action) => void,
  connector?: Connector,
) {
  const store = storeFor('gallery:1:' + (safe ? 'safe' : 'wallet') + ':' + (account ?? ''));
  const op = useSyncExternalStore(store.subscribe, store.get);
  const [attempt, retry] = useState(0);
  const [unknown, setUnknown] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState<Hash>();
  const session = useRef<AbortController>();
  useEffect(() => {
    const controller = (session.current = new AbortController());
    return () => controller.abort();
  }, []);

  function failed(action: Action) {
    store.set();
    const warning = 'Not confirmed. Check your wallet or Safe history before retrying.';
    if (action.kind === 'withdraw') setError(warning);
    else toast.error(warning);
  }
  async function send(action: Action) {
    if (!account || latest === undefined || store.get()) return;
    const signing = { action, previous: String(latest), phase: 'signing' } as const;
    store.set(signing);
    setError('');
    setConfirmed(undefined);
    const { signal } = session.current!;
    try {
      const result = await submit(
        action,
        account,
        safe,
        signal,
        () => {
          store.set({ ...signing, phase: 'requesting' });
        },
        connector,
      );
      store.set(
        result.proposal
          ? { ...signing, phase: 'proposal', id: result.proposal }
          : { ...signing, phase: 'receipt', id: result.hash },
      );
    } catch (error) {
      // Only a definite provider rejection rules out a send once dispatch has started.
      const rejected =
        !safe &&
        error instanceof BaseError &&
        error.walk((cause) => cause instanceof UserRejectedRequestError);
      if (store.get()?.phase === 'requesting' && !rejected) store.set({ ...signing, phase: 'unresolved' });
      else if (signal.aborted) store.set();
      else failed(action);
    }
  }

  useEffect(() => {
    if (op?.phase === 'sync' && latest !== undefined && latest > BigInt(op.previous) && store.get() === op)
      store.set();
  }, [op, latest, store]);

  useEffect(() => {
    setUnknown(false);
    if (!op || !('id' in op) || op.phase === 'sync') return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let delay = 5000;
    const active = () => !controller.signal.aborted && store.get() === op;
    async function check(current: Extract<Operation, { id: Hash }>) {
      try {
        if (current.phase === 'proposal') {
          if (!safe) throw Error('Missing Safe');
          const hash = await safe.status(current.id);
          if (!active()) return;
          setUnknown(false);
          delay = 5000;
          if (hash === null) failed(current.action);
          else if (hash) store.set({ ...current, phase: 'receipt', id: hash });
          else timer = setTimeout(() => void check(current), 5000);
          return;
        }
        const hash = await confirm(current.id, controller.signal);
        if (!active()) return;
        if (!hash) return failed(current.action);
        if (current.action.kind === 'refresh') {
          store.set({ ...current, phase: 'sync', id: hash });
          toast.success('Your inactivity period has been reset successfully!', { position: 'bottom-center' });
        } else {
          setConfirmed(hash);
          store.set();
        }
        onConfirmed(current.action);
      } catch {
        if (!active()) return;
        setUnknown(true);
        delay = Math.min(delay * 2, 60000);
        timer = setTimeout(() => void check(current), delay);
      }
    }
    void check(op);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [op, store, safe, attempt, onConfirmed]);
  return {
    send,
    confirmed,
    error,
    reset: () => {
      setConfirmed(undefined);
      setError('');
    },
    unresolvedAction: op?.phase === 'unresolved' ? op.action : undefined,
    reconcile:
      op?.phase === 'unresolved'
        ? (executed: boolean) => {
            if (store.get() !== op) return;
            if (executed) {
              store.set(op.action.kind === 'refresh' ? { ...op, phase: 'sync' } : undefined);
              onConfirmed(op.action);
            } else store.set();
          }
        : undefined,
    progress:
      safe && op?.phase === 'requesting'
        ? 'Check your Safe…'
        : safe && op?.phase === 'unresolved'
          ? 'Safe proposal status unknown'
          : op
            ? messages[op.phase]
            : '',
    withdrawing: op?.action.kind === 'withdraw',
    syncing: op?.phase === 'sync',
    tracking:
      op && (op.phase === 'proposal' || op.phase === 'receipt')
        ? { id: op.id, unknown, retry: () => retry((n) => n + 1) }
        : undefined,
  };
}
