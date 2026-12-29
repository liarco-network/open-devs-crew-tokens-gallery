import styles from './TokensListComponent.module.scss';

import { useState } from 'react';

import { useCollectionContext } from '../../scripts/CollectionContext';
import TokenPopupCard from '../TokenPopupCard';

import type { TokenData } from '../../scripts/utils/Aux';

const TokensListComponent = ({ queryParam }: { queryParam: string }) => {
  const [popupTokenData, setPopupTokenData] = useState<TokenData>();
  const { tokensData } = useCollectionContext();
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
                  onClick={() => setPopupTokenData(token)}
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

      {popupTokenData !== undefined && (
        <TokenPopupCard token={popupTokenData} callback={() => setPopupTokenData(undefined)} />
      )}
    </>
  );
};

export default TokensListComponent;
