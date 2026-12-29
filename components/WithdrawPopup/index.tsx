import Modal from '../Modal';
import styles from './WithdrawPopup.module.scss';

import { useMemo } from 'react';

import { TransactionStatus, useCollectionContext } from '../../scripts/CollectionContext';
import { formatEtherValue } from '../../scripts/utils/Aux';
import TransactionLinkEtherscan from '../util/TransactionLinkEtherscan';
import TokenThumbnail from '../TokenThumbnail';
import Button from '../Button';

interface Props {
  closePopupCallback: () => void;
}

const WithdrawPopup = ({ closePopupCallback }: Props) => {
  const { userWallet, withdrawData, progress, canWrite, error } = useCollectionContext();

  const handleClosePopup = () => {
    closePopupCallback();
    withdrawData.reset();
  };

  const selectedTokensWithdrawAmount = useMemo(() => {
    let total = 0n;

    if (userWallet.selectedTokens && userWallet.tokensData) {
      userWallet.tokensData.forEach((token) => {
        if (userWallet.selectedTokens.includes(Number(token.tokenId))) {
          total += token.tokenBalance;
        }
      });
    }

    return formatEtherValue(total);
  }, [userWallet.selectedTokens, userWallet.tokensData]);

  return (
    <Modal
      label="Confirm withdrawal"
      close={() => {
        if (!withdrawData.withdrawLoading) handleClosePopup();
      }}
    >
      <div
        className={styles.withdrawPopup}
        onClick={() => (withdrawData.withdrawLoading ? null : handleClosePopup())}
      >
        <div className={styles.popup} onClick={(e) => e.stopPropagation()}>
          {!withdrawData.withdrawLoading && !withdrawData.withdrawSuccess && (
            <>
              <p>
                You are about to withdraw <strong>{selectedTokensWithdrawAmount} ETH</strong> from the
                following{' '}
                {userWallet.selectedTokens.length !== 1
                  ? `${userWallet.selectedTokens.length} tokens:`
                  : `token:`}{' '}
              </p>
              {userWallet.selectedTokens.length !== 1 ? (
                <ul>
                  {userWallet.selectedTokens.map((token, key) => (
                    <li key={key}>
                      <TokenThumbnail tokenId={token} />
                      <span>#{token}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className={styles.singleToken}>
                  <TokenThumbnail tokenId={userWallet.selectedTokens[0]} />
                </div>
              )}
              {error && <p role="alert">{error}</p>}
              <p className={styles.continueMessage}>Are you sure you want to continue?</p>
              <p className={styles.subMessage}>You will be prompted to confirm the choice</p>
              <div className={styles.choice}>
                <Button
                  disabled={!canWrite || !userWallet.diamondHolderToken || !userWallet.selectedTokens.length}
                  onClick={withdrawData.withdraw}
                >
                  Yes
                </Button>
                <Button onClick={handleClosePopup}>No</Button>
              </div>
            </>
          )}

          {withdrawData.withdrawLoading && (
            <div className={styles.contentContainer}>
              <p className={styles.progress}>Withdraw in progress...</p>
              <p role="status" className={styles.subMessage}>
                {progress}
              </p>
              <TransactionStatus onResolved={closePopupCallback} />
              <Button onClick={closePopupCallback}>Hide</Button>
            </div>
          )}

          {withdrawData.withdrawSuccess && (
            <div className={styles.contentContainer}>
              <p className={styles.success}>Success!</p>

              {withdrawData.withdrawTransactionHash && (
                <TransactionLinkEtherscan txAddress={withdrawData.withdrawTransactionHash}>
                  View TX on Etherscan
                </TransactionLinkEtherscan>
              )}

              <div className={styles.choice}>
                <Button onClick={handleClosePopup}>Close</Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default WithdrawPopup;
