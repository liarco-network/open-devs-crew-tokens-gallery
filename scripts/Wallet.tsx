import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  connect,
  createConfig,
  createStorage,
  disconnect,
  getConnection,
  getConnectors,
  injected,
  reconnect,
  switchChain,
  watchConnection,
  watchConnectors,
  type Connector,
} from '@wagmi/core';
import { getAddress, http, type Address } from 'viem';
import { mainnet } from 'viem/chains';
import { toast } from 'react-toastify';
import type { SafeSession } from './safe';

export const rpc = import.meta.env.VITE_RPC_URL || 'https://ethereum-rpc.publicnode.com';
// Some browsers throw on the storage getter itself. Avoid wagmi's eager default.
function walletStorage() {
  for (const key of ['localStorage', 'sessionStorage'] as const) {
    try {
      const storage = window[key];
      storage.getItem('wagmi.store');
      return createStorage({
        storage: {
          getItem(name) {
            try {
              return storage.getItem(name);
            } catch {
              return null;
            }
          },
          setItem(name, value) {
            try {
              storage.setItem(name, value);
            } catch {
              /* Quota or access changed. */
            }
          },
          removeItem(name) {
            try {
              storage.removeItem(name);
            } catch {
              /* Access changed. */
            }
          },
        },
      });
    } catch {
      /* Try the next available storage scope. */
    }
  }
  return null;
}

export const config = createConfig({
  storage: walletStorage(),
  chains: [mainnet],
  connectors: [injected()],
  transports: { [mainnet.id]: http(rpc) },
  multiInjectedProviderDiscovery: true,
});

interface Wallet {
  address?: Address;
  ready: boolean;
  wrongChain: boolean;
  connectors: readonly Connector[];
  safe?: SafeSession;
  safeUnavailable: boolean;
  embedded: boolean;
  choose: (connector: Connector) => Promise<void>;
  leave: () => void;
  switchNetwork: () => void;
}
const Context = createContext<Wallet | null>(null);
export const useWallet = () => useContext(Context)!;

export function WalletProvider({ children }: { children: ReactNode }) {
  const embedded = window.parent !== window;
  const [ready, setReady] = useState(false);
  const [connection, setConnection] = useState(() => getConnection(config));
  const [connectors, setConnectors] = useState(() => getConnectors(config));
  const [safeUnavailable, setSafeUnavailable] = useState(false);
  const [safe, setSafe] = useState<SafeSession>();
  useEffect(() => {
    if (embedded) {
      let stopped = false;
      let timer: ReturnType<typeof setTimeout>;
      async function refresh() {
        try {
          const session = await (await import('./safe')).getSafe();
          if (!stopped) {
            setSafe((previous) => (previous?.key === session.key ? previous : session));
            setSafeUnavailable(false);
          }
        } catch {
          // A failed poll does not mean the Safe disconnected. Keep the pending request alive.
          if (!stopped) setSafeUnavailable(true);
        } finally {
          if (!stopped) {
            setReady(true);
            timer = setTimeout(refresh, 4000);
          }
        }
      }
      void refresh();
      return () => {
        stopped = true;
        clearTimeout(timer);
      };
    }
    const stop = watchConnection(config, { onChange: setConnection });
    const stopList = watchConnectors(config, { onChange: setConnectors });
    setConnectors(getConnectors(config));
    void reconnect(config)
      .catch(() => toast.error('Could not reconnect. Please connect manually.'))
      .finally(() => setReady(true));
    return () => {
      stop();
      stopList();
    };
  }, [embedded]);
  const announced = connectors.filter((c) => c.id !== 'injected');
  const address = embedded ? safe?.address : connection.address && getAddress(connection.address);
  const value: Wallet = {
    ready,
    address,
    safe,
    embedded,
    safeUnavailable,
    wrongChain: !!address && (embedded ? safe?.chainId : connection.chainId) !== mainnet.id,
    connectors: announced.length ? announced : connectors,
    async choose(connector) {
      try {
        await connect(config, { connector });
      } catch {
        toast.error('Open an Ethereum wallet in this browser and approve the connection.');
      }
    },
    leave() {
      void disconnect(config).catch(() => toast.error('Could not disconnect.'));
    },
    switchNetwork() {
      void switchChain(config, { chainId: mainnet.id }).catch(() =>
        toast.error('Switch to Ethereum Mainnet in your wallet.', { position: 'bottom-center' }),
      );
    },
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
