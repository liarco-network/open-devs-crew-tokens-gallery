import styles from './WalletExpirationNotice.module.scss';

import moment from 'moment';
import { useWallet } from '../../scripts/Wallet';
import { useCollectionContext } from '../../scripts/CollectionContext';
import { getSafeLatestActivityTimestamp, parseDate } from '../../scripts/utils/Aux';

const WALLET_EXPIRATION_SAFETY_WINDOW = 60 * 86400;

const WalletExpirationNotice = () => {
  const { safe } = useWallet();
  const { userWallet, addressInactivityTimeFrame, refresh, canWrite, progress, withdrawData } =
    useCollectionContext();
  if (
    !userWallet.tokensData?.length ||
    userWallet.latestWithdrawTimestamp === undefined ||
    !addressInactivityTimeFrame
  )
    return null;
  const isWalletPage = location.pathname.startsWith('/wallet');
  const safeLatestActivityTimestamp = getSafeLatestActivityTimestamp(
    userWallet.latestWithdrawTimestamp,
    userWallet.tokensData,
  );
  const expirationTimestamp = addressInactivityTimeFrame + safeLatestActivityTimestamp;
  const now = Date.now() / 1000;
  return expirationTimestamp - WALLET_EXPIRATION_SAFETY_WINDOW < now ? (
    <div className={styles.wrapper}>
      <div className={styles.title}>Wallet Expiration Notice</div>
      <p>
        This collection implements <strong>a time-based inactivity period for wallets</strong> to ensure the
        project can continue to grow, even if one or more holders become completely inactive. To keep your
        wallet active, you must perform specific activities at least once every two years. This can be done
        either by sending a free (gas-only) transaction to the contract or by withdrawing ETH from a token.
        <br />
        If you do not complete this step, you won&apos;t lose your NFTs, but you may lose the balance stored
        in them. You can find more detailed information{' '}
        <a
          href="https://docs.opendevs.io/docs/collections/time-based-inactivity"
          target="_blank"
          rel="noreferrer"
        >
          here
        </a>
        .
      </p>
      <p>
        Based on the available on-chain data, your wallet will become inactive on{' '}
        <strong>{parseDate(expirationTimestamp)}</strong> ({moment(expirationTimestamp * 1000).fromNow()}). We
        recommend taking action before this date to avoid any potential losses.
        {!safe?.readOnly &&
          (isWalletPage ? (
            <> You can click the button below to refresh the inactivity period.</>
          ) : (
            <>
              {' '}
              Your <a href="/wallet">wallet page</a> offers a convenient UI to do so, or you can click the
              button below to refresh the inactivity period.
            </>
          ))}
      </p>
      <button className={styles.button} onClick={refresh} disabled={!canWrite}>
        {withdrawData.withdrawLoading ? 'Refresh inactivity period' : progress || 'Refresh inactivity period'}
      </button>

      {!isWalletPage && !safe?.readOnly ? (
        <>
          <p>
            If you prefer using <strong>Etherscan</strong> you can call{' '}
            <strong>one of the following functions</strong> on the contract:
          </p>
          <ul>
            <li>
              <a
                href="https://etherscan.io/address/0x5bfbf78d81cd7d255dfa44d9f568375131361775#writeContract#F6"
                target="_blank"
                rel="noreferrer"
              >
                refreshLatestWithdrawalTimestamp()
              </a>
              : Call this function with no parameters to reset the inactivity period for another 2 years
              (starting from now) without affecting your tokens.
            </li>
            <li>
              <a
                href="https://etherscan.io/address/0x5bfbf78d81cd7d255dfa44d9f568375131361775#writeContract#F17"
                target="_blank"
                rel="noreferrer"
              >
                withdraw()
              </a>
              : Use this function by passing the ID of a token you have held for at least 90 days, along with
              a list of token IDs from which you want to withdraw the balance (e.g. <code>[13,23,42]</code>).
            </li>
          </ul>
        </>
      ) : null}
    </div>
  ) : null;
};

export default WalletExpirationNotice;
