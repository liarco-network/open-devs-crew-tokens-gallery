import './styles/globals.scss';
import 'react-toastify/dist/ReactToastify.css';
import { createRoot } from 'react-dom/client';
import { ToastContainer } from 'react-toastify';
import Home from './pages';
import Wallet from './pages/wallet';
import { WalletProvider } from './scripts/Wallet';
import { CollectionProvider } from './scripts/CollectionContext';

const Page = /^\/wallet(?:\.html|\/)?$/.test(location.pathname) ? Wallet : Home;
createRoot(document.getElementById('root')!).render(
  <WalletProvider>
    <CollectionProvider>
      <Page />
    </CollectionProvider>
    <ToastContainer position="top-center" />
  </WalletProvider>,
);
