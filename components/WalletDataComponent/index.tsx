import { useCollectionContext } from '../../scripts/CollectionContext';
import styles from './WalletDataComponent.module.scss';

import { useState } from 'react';
import { useSearch } from '../../scripts/useSearch';

import UserInfoWidget from '../UserInfoWidget';
import UserTokensComponent from '../UserTokensComponent';
import WithdrawPopup from '../WithdrawPopup';

const WalletDataComponent = () => {
  const { withdrawData, progress, error, unresolvedAction } = useCollectionContext();
  const [isUserWithdrawing, setIsUserWithdrawing] = useState(false);
  const [collectionQuery, setCollectionQuery] = useState('');
  const debouncedCollectionQuery = useSearch(collectionQuery);

  return (
    <>
      <div className={styles.tokensList}>
        <div className={styles.widgets}>
          <UserInfoWidget openPopupCallback={() => setIsUserWithdrawing(true)} />
          <input
            className={styles.searchBar}
            aria-label="Search Token ID"
            placeholder="Search Token ID"
            type={'number'}
            value={collectionQuery}
            onChange={(e) => setCollectionQuery(e.target.value)}
          />
        </div>

        <UserTokensComponent queryParam={debouncedCollectionQuery} />
      </div>

      {!isUserWithdrawing && (withdrawData.withdrawLoading || withdrawData.withdrawSuccess || error) && (
        <button className="button" onClick={() => setIsUserWithdrawing(true)}>
          {unresolvedAction?.kind === 'withdraw'
            ? 'Review interrupted withdrawal'
            : progress || error || 'View confirmed withdrawal'}
        </button>
      )}
      {isUserWithdrawing && <WithdrawPopup closePopupCallback={() => setIsUserWithdrawing(false)} />}
    </>
  );
};

export default WalletDataComponent;
