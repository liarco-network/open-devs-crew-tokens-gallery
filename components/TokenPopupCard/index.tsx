import Modal from '../Modal';
import InlineIcon from '../InlineIcon';
import styles from './TokenPopupCard.module.scss';

import { useEffect, useState } from 'react';

import { formatEtherValue, parseDate, traitKey } from '../../scripts/utils/Aux';
import { useCollectionContext } from '../../scripts/CollectionContext';
import AddressLinkEtherscan from '../util/AddressLinkEtherscan';
import AddressLinkOpenSea from '../util/AddressLinkOpenSea';
import WalletAddress from '../util/WalletAddress';

import OpenSeaLogo from '../../assets/images/icons/opensea.svg?raw';
import CloseIcon from '../../assets/images/icons/close.svg?raw';

import type { TokenData } from '../../scripts/utils/Aux';

interface Props {
  token: TokenData;
  callback: () => void;
}

const TIMEOUT_DURATION_MS = 3000;

const TokenPopupCard = ({ token, callback }: Props) => {
  const [timeoutRequest, setTimeoutRequest] = useState(false);

  const { traitsData, tokensTraitData, retryMetadata } = useCollectionContext();

  const tokenTraits = tokensTraitData?.[traitKey(token.tokenId)];

  useEffect(() => {
    const timeId = setTimeout(() => {
      setTimeoutRequest(true);
    }, TIMEOUT_DURATION_MS);

    return () => {
      clearTimeout(timeId);
    };
  }, []);

  return (
    <Modal label="Token details" close={callback}>
      <div className={styles.backDrop} onClick={callback}>
        <div className={styles.popupCard} onClick={(e) => e.stopPropagation()}>
          <button title="Close the popup" className={styles.closeButton} onClick={callback}>
            <InlineIcon markup={CloseIcon} />
          </button>

          <div className={styles.header}>
            <div>
              <h1>Open Dev #{Number(token.tokenId)}</h1>
              <a
                aria-label="View token on OpenSea"
                href={`https://opensea.io/assets/ethereum/0x5bfbf78d81cd7d255dfa44d9f568375131361775/${Number(token.tokenId)}`}
                target="_blank"
                rel="noreferrer"
              >
                <InlineIcon markup={OpenSeaLogo} />
              </a>
            </div>
          </div>

          <div className={styles.contentContainer}>
            <img src={`https://cdn.opendevs.io/tokens/public/thumbnails/${token.tokenId}.jpg`} alt="" />

            <div className={styles.rightSide}>
              <dl className={styles.tokenInfo}>
                <div>
                  <dt>Owner</dt>
                  <dd className={styles.owner}>
                    <WalletAddress address={token.ownerAddress} />{' '}
                    <AddressLinkEtherscan address={token.ownerAddress} />{' '}
                    <AddressLinkOpenSea address={token.ownerAddress} />
                  </dd>
                </div>
                <div>
                  <dt>Token balance</dt>
                  <dd>{formatEtherValue(token.tokenBalance)} ETH</dd>
                </div>
                <div>
                  <dt>Latest transfer</dt>
                  <dd>{parseDate(token.ownershipStartTimestamp)}</dd>
                </div>
                <div>
                  <dt>Latest owner activity</dt>
                  <dd>
                    {token.ownerLatestActivityTimestamp === 0n
                      ? parseDate(token.ownershipStartTimestamp)
                      : parseDate(token.ownerLatestActivityTimestamp)}
                  </dd>
                </div>
                {tokenTraits?.openRarity && (
                  <div>
                    <dt>OpenRarity Rank</dt>
                    <dd>#{tokenTraits.openRarity.rank}</dd>
                  </div>
                )}
              </dl>

              <div className={styles.tokenTraits}>
                {Array.isArray(tokenTraits?.traits) && traitsData ? (
                  <dl>
                    {tokenTraits.traits.map((trait, index) => {
                      return (
                        <div key={index}>
                          <dt>{traitsData[index]?.name}</dt>
                          <dd>{traitsData[index]?.values?.[trait]}</dd>
                        </div>
                      );
                    })}
                  </dl>
                ) : retryMetadata ? null : !timeoutRequest ? (
                  <p>LOADING DATA</p>
                ) : (
                  <p className={styles.notAvailable}>Data is not available for this token yet!</p>
                )}
                {retryMetadata && (
                  <div role="status">
                    Metadata unavailable. {tokenTraits && 'Showing saved traits.'}{' '}
                    <button className="button" onClick={retryMetadata}>
                      Retry metadata
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};

export default TokenPopupCard;
