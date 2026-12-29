import styles from './TokensListComponent.module.scss';

import { useTokenDetails } from '../../scripts/useTokenDetails';

import { useCollectionContext } from '../../scripts/CollectionContext';
import TokenPopupCard from '../TokenPopupCard';

const TokensListComponent = ({ queryParam }: { queryParam: string }) => {
  const { tokensData } = useCollectionContext();
  const details = useTokenDetails(tokensData);

  const collectionTokenData = tokensData?.filter((token) => token.tokenId.toString().includes(queryParam));

  return (
    <>
      {collectionTokenData && (
        <ul className={styles.tokenList}>
          {collectionTokenData.map((token) => {
            const tokenId = token.tokenId.toString();
            return (
              <li key={tokenId}>
                <button
                  className="block w-full text-left"
                  aria-label={`View token #${tokenId}`}
                  onClick={() => details.open(token.tokenId)}
                >
                  <div>
                    <img
                      src={`https://cdn.opendevs.io/tokens/public/thumbnails/${tokenId}.jpg`}
                      alt={`Token ${tokenId} thumbnail`}
                      loading="lazy"
                    />
                  </div>
                  <span>#{tokenId}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {collectionTokenData && collectionTokenData.length === 0 && (
        <p className={styles.noResults}>No results</p>
      )}

      {details.token !== undefined && <TokenPopupCard token={details.token} callback={details.close} />}
    </>
  );
};

export default TokensListComponent;
