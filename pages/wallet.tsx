import { useWallet } from '../scripts/Wallet';
import styles from '../styles/Wallet.module.scss';

import { useEffect } from 'react';
import { BiGridAlt } from 'react-icons/bi';

import WalletExpirationNotice from '../components/WalletExpirationNotice';
import CustomConnectButton from '../components/CustomConnectButton';
import WalletDataComponent from '../components/WalletDataComponent';
import MessageBox from '../components/MessageBox';

import OdcLogo from '../assets/images/odc-logo.png';

const Wallet = () => {
  const { ready, address, wrongChain, embedded } = useWallet();
  useEffect(() => {
    if (!embedded && ready && !address) location.replace('/');
  }, [ready, address, embedded]);
  return (
    <>
      <main className={styles.main}>
        <div className={styles.titleBar}>
          <div className={styles.leftSide}>
            <a href="/">
              <img src={OdcLogo} alt="Open Devs Crew logo" />
            </a>
          </div>
          <div className={styles.rightSide}>
            <a aria-label="Gallery" href="/" className="button">
              <BiGridAlt /> <span>Gallery</span>
            </a>
            <CustomConnectButton />
          </div>
        </div>

        <WalletExpirationNotice />

        {address ? (
          !wrongChain ? (
            <WalletDataComponent />
          ) : (
            <MessageBox
              title={'Wrong network!'}
              message={
                'You are connected to the wrong network, please change your settings using the button above.'
              }
            />
          )
        ) : (
          <></>
        )}
      </main>
    </>
  );
};

export default Wallet;
