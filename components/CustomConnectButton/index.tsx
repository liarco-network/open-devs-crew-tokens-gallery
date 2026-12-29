import styles from './CustomConnectButton.module.scss';
import { BiLogIn, BiUnlink, BiUser } from 'react-icons/bi';
import { useRef } from 'react';
import { useWallet } from '../../scripts/Wallet';
import Button from '../Button';

export default function CustomConnectButton() {
  const { address, wrongChain, embedded, safe, ready, connectors, choose, leave, switchNetwork } =
    useWallet();
  const dialog = useRef<HTMLDialogElement>(null);
  if (embedded)
    return (
      <Button disabled>
        {!ready
          ? 'Checking Safe…'
          : !safe
            ? 'Safe unavailable'
            : wrongChain
              ? 'Switch Safe to Ethereum'
              : safe.readOnly
                ? 'Safe (read only)'
                : 'Safe ' + address?.slice(0, 6)}
      </Button>
    );
  const label = address ? address.slice(0, 6) + '…' + address.slice(-4) : 'Connect';
  return (
    <>
      {wrongChain && (
        <Button
          className={styles.wrongNetworkButton}
          aria-label="Switch to Ethereum Mainnet"
          onClick={switchNetwork}
        >
          <BiUnlink />
          <span>Wrong network</span>
        </Button>
      )}
      <Button
        className={address ? undefined : styles.connectWalletButton}
        disabled={!ready}
        aria-label={address ? 'Manage wallet ' + address : 'Connect'}
        onClick={() =>
          !address && connectors.length === 1 ? void choose(connectors[0]) : dialog.current?.showModal()
        }
      >
        {address ? <BiUser /> : <BiLogIn />}
        <span>{label}</span>
      </Button>
      <dialog ref={dialog} aria-label="Wallet options" className="m-auto rounded-xl p-6 shadow-xl">
        <div className="flex flex-col gap-4">
          {address ? (
            <>
              <p className="break-all">{address}</p>
              <Button
                onClick={() => {
                  dialog.current?.close();
                  leave();
                }}
              >
                Disconnect
              </Button>
            </>
          ) : (
            connectors.map((c) => (
              <Button
                key={c.uid}
                onClick={() => {
                  dialog.current?.close();
                  void choose(c);
                }}
              >
                {c.name}
              </Button>
            ))
          )}
          <Button onClick={() => dialog.current?.close()}>Cancel</Button>
        </div>
      </dialog>
    </>
  );
}
