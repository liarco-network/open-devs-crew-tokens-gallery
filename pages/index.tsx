import InlineIcon from '../components/InlineIcon';
import { useWallet } from '../scripts/Wallet';
import styles from '../styles/Home.module.scss';

import { useEffect, useState } from 'react';
import { useSearch } from '../scripts/useSearch';
import { BiWalletAlt } from 'react-icons/bi';

import WalletExpirationNotice from '../components/WalletExpirationNotice';
import TokensListComponent from '../components/TokensListComponent';
import CustomConnectButton from '../components/CustomConnectButton';

import OdcLogo from '../assets/images/odc-logo.png';
import Github from '../assets/images/icons/github.svg?raw';

const Home = () => {
  const [collectionQuery, setCollectionQuery] = useState('');
  const { address: isUserConnected } = useWallet();
  const [githubButtonInView, setGithubButtonInView] = useState(false);

  const debouncedCollectionQuery = useSearch(collectionQuery);

  const handleGithubScroll = () => {
    setGithubButtonInView(window.scrollY < window.innerHeight);
  };

  useEffect(() => {
    window.addEventListener('scroll', handleGithubScroll);

    handleGithubScroll();

    return () => {
      window.removeEventListener('scroll', handleGithubScroll);
    };
  }, []);

  return (
    <>
      <main className={styles.main}>
        <a
          aria-label="GitHub"
          id={styles.githubContainer}
          className={githubButtonInView ? styles.githubButtonView : styles.githubButtonHidden}
          href="https://github.com/liarco-network/open-devs-crew-tokens-gallery"
          target="_blank"
          rel="noreferrer"
        >
          <span>GitHub</span>
          <InlineIcon markup={Github} />
        </a>
        <div className={styles.titleBar}>
          <div className={styles.leftSide}>
            <a href="/">
              <img src={OdcLogo} alt="Open Devs Crew logo" />
            </a>
          </div>
          <div className={styles.rightSide}>
            {isUserConnected ? (
              <a aria-label="Wallet" href="/wallet" className="button">
                <BiWalletAlt /> Wallet
              </a>
            ) : (
              <CustomConnectButton />
            )}
          </div>
        </div>

        <WalletExpirationNotice />

        <input
          aria-label="Search Token ID"
          placeholder="Search Token ID"
          type={'number'}
          value={collectionQuery}
          onChange={(e) => setCollectionQuery(e.target.value)}
        />

        <TokensListComponent queryParam={debouncedCollectionQuery} />
      </main>
    </>
  );
};

export default Home;
