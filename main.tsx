import './styles/globals.scss';
import 'react-toastify/dist/ReactToastify.css';
import { createRoot } from 'react-dom/client';
import { ToastContainer } from 'react-toastify';
import Home from './pages';
import Wallet from './pages/wallet';
import { WalletProvider } from './scripts/Wallet';
import { CollectionProvider } from './scripts/CollectionContext';
import { suspendTransactions } from './scripts/useTransaction';

const Page = /^\/wallet(?:\.html|\/)?$/.test(location.pathname) ? Wallet : Home;
const container = document.getElementById('root')!;
const app = (
  <WalletProvider>
    <CollectionProvider>
      <Page />
    </CollectionProvider>
    <ToastContainer position="top-center" />
  </WalletProvider>
);

let root = createRoot(container);
root.render(app);

// History can restore an entire document, including a wallet disconnected on another page.
window.addEventListener('pagehide', (event) => {
  if (!event.persisted) return;
  root.unmount();
  suspendTransactions();
});
window.addEventListener('pageshow', (event) => {
  if (!event.persisted) return;
  root = createRoot(container);
  root.render(app);
});
