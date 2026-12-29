import { useEffect, useState } from 'react';

type Trait = { name: string; values: string[] };
type Entry = { openRarity?: { rank: number; score?: number }; traits: number[] };
interface Metadata {
  fetchedAt?: number;
  traitsData: Trait[];
  tokensData: Record<string, Entry>;
}
const key = 'token_general_data';
const maxAge = 60 * 60 * 1000;
const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

function validMetadata(value: unknown): value is Metadata {
  if (!isObject(value) || !Array.isArray(value.traitsData) || !isObject(value.tokensData)) return false;
  const traits = value.traitsData;
  return (
    traits.every(
      (t) =>
        isObject(t) &&
        typeof t.name === 'string' &&
        Array.isArray(t.values) &&
        t.values.every((v) => typeof v === 'string'),
    ) &&
    Object.values(value.tokensData).every(
      (t) =>
        isObject(t) &&
        Array.isArray(t.traits) &&
        t.traits.every(
          (index, i) => Number.isInteger(index) && typeof traits[i]?.values[index] === 'string',
        ) &&
        (t.openRarity == null || (isObject(t.openRarity) && typeof t.openRarity.rank === 'number')),
    )
  );
}

export function useMetadata(total?: bigint) {
  const [data, setData] = useState<Metadata>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!total) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const schedule = (delay: number) => {
      timer = setTimeout(() => retry((n) => n + 1), delay);
    };
    async function load() {
      setFailed(false);
      if (!attempt) {
        try {
          const cached = JSON.parse(localStorage.getItem(key) || 'null');
          if (validMetadata(cached)) {
            setData(cached);
            const age = Date.now() - Number(cached.fetchedAt);
            if (age >= 0 && age < maxAge && BigInt(Object.keys(cached.tokensData).length) === total) {
              schedule(maxAge - age);
              return;
            }
          }
        } catch {
          /* Storage is optional. */
        }
      }
      try {
        const response = await fetch('https://cdn.opendevs.io/data/public/general.json', {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
        });
        if (!response.ok) throw Error('Metadata request failed');
        const result = await response.json();
        if (controller.signal.aborted) return;
        if (!validMetadata(result) || !Object.keys(result.tokensData).length) throw Error('Invalid metadata');
        setData(result);
        try {
          localStorage.setItem(key, JSON.stringify({ ...result, fetchedAt: Date.now() }));
        } catch {
          /* Cache quota or private mode. */
        }
        schedule(maxAge);
      } catch {
        if (!controller.signal.aborted) {
          setFailed(true);
          schedule(60000);
        }
      }
    }
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [total, attempt]);
  return { data, retryMetadata: failed ? () => retry((n) => n + 1) : undefined };
}
