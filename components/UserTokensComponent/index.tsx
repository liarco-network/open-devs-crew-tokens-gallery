import styles from './UserTokensComponent.module.scss';

import { useTokenDetails } from '../../scripts/useTokenDetails';

import { useCollectionContext } from '../../scripts/CollectionContext';
import UserTokenElement from './UserTokenElement';
import TokenPopupCard from '../TokenPopupCard';

interface Props {
  queryParam: string;
}

const UserTokensComponent = ({ queryParam }: Props) => {
  const { userWallet, setAllSelectedTokens } = useCollectionContext();
  const details = useTokenDetails(userWallet.tokensData);

  const queriedTokens = userWallet.tokensData?.filter((t) => t.tokenId.toString().includes(queryParam));
  const visible = new Set(queriedTokens?.map((t) => Number(t.tokenId)));
  const hiddenSelectedTokens = userWallet.selectedTokens.some((id) => !visible.has(id));
  const payable = userWallet.tokensData?.filter((t) => t.tokenBalance > 0n).length ?? 0;
  const isAllSelected = payable > 0 && userWallet.selectedTokens.length === payable;

  return (
    <>
      {queriedTokens && (
        <>
          {hiddenSelectedTokens && userWallet.selectedTokens.length > 0 && (
            <span className={styles.filtersNotification}>
              Some selected tokens are hidden by your search filters!
            </span>
          )}
          <div className={styles.tokenListHeader}>
            <input
              className={styles.selectAll}
              type="checkbox"
              checked={isAllSelected}
              onChange={(e) => setAllSelectedTokens(e.target.checked)}
              disabled={!payable}
              title={`${isAllSelected ? 'Deselect' : 'Select'} all`}
            />
            <span className={styles.hideable}>Open Dev</span>
            <span>ID</span>
            <span>Balance</span>
            <span>Received</span>
          </div>
          <ul className={styles.userTokensList}>
            {queriedTokens.map((token) => {
              return (
                <UserTokenElement
                  key={token.tokenId.toString()}
                  token={token}
                  popupCallback={() => details.open(token.tokenId)}
                />
              );
            })}
          </ul>
          {queriedTokens.length === 0 && userWallet.tokensData?.length !== 0 && (
            <span className={styles.noTokenMatch}>No tokens match the search!</span>
          )}
        </>
      )}
      {details.token !== undefined && <TokenPopupCard token={details.token} callback={details.close} />}
    </>
  );
};

export default UserTokensComponent;
