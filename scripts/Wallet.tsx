import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  connect,
  createConfig,
  createStorage,
  disconnect,
  getConnections,
  getConnectors,
  injected,
  reconnect,
  switchChain,
  watchConnections,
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
  connector?: Connector;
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
  const [connections, setConnections] = useState(() => getConnections(config));
  const [selected, setSelected] = useState<Connector>();
  const connection = selected && connections.find((item) => item.connector.uid === selected.uid);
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
    const stop = watchConnections(config, { onChange: setConnections });
    const stopList = watchConnectors(config, { onChange: setConnectors });
    setConnectors(getConnectors(config));
    // An empty connector list makes wagmi try every announced provider.
    async function restore() {
      const id = await config.storage?.getItem('recentConnectorId');
      const connector = getConnectors(config).find((item) => item.id === id);
      if (!connector) {
        // A restored document can still have a live wagmi connection after a disconnect elsewhere.
        // Forget that local cache without revoking permissions on the provider.
        if (getConnections(config).length)
          config.setState((state) => ({
            ...state,
            connections: new Map(),
            current: null,
            status: 'disconnected',
          }));
        return;
      }
      const restored = await reconnect(config, { connectors: [connector] });
      if (restored.length) setSelected(connector);
    }
    void restore()
      .catch(() => toast.error('Could not reconnect. Please connect manually.'))
      .finally(() => setReady(true));
    return () => {
      stop();
      stopList();
    };
  }, [embedded]);
  const announced = connectors.filter((c) => c.id !== 'injected');
  const address = embedded ? safe?.address : connection?.accounts[0] && getAddress(connection.accounts[0]);
  const value: Wallet = {
    ready,
    address,
    safe,
    embedded,
    safeUnavailable,
    wrongChain: !!address && (embedded ? safe?.chainId : connection?.chainId) !== mainnet.id,
    connector: connection?.connector,
    connectors: announced.length ? announced : connectors,
    async choose(connector) {
      setReady(false);
      try {
        if (!getConnections(config).some((item) => item.connector.uid === connector.uid)) {
          await connect(config, { connector });
        } else {
          await config.storage?.setItem('recentConnectorId', connector.id);
        }
        setSelected(connector);
      } catch {
        toast.error('Open an Ethereum wallet in this browser and approve the connection.');
      } finally {
        setReady(true);
      }
    },
    async leave() {
      if (!connection) return;
      setReady(false);
      setSelected(undefined);
      try {
        await config.storage?.removeItem('recentConnectorId');
        await disconnect(config, { connector: connection.connector });
      } catch {
        toast.error('Check your wallet permissions. The provider did not confirm disconnection.');
      } finally {
        // Disconnect may promote a different connection internally. Never restore it.
        await config.storage?.removeItem('recentConnectorId');
        setReady(true);
      }
    },
    switchNetwork() {
      void switchChain(config, { connector: selected, chainId: mainnet.id }).catch(() =>
        toast.error('Switch to Ethereum Mainnet in your wallet.', { position: 'bottom-center' }),
      );
    },
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
