import styles from './UserTokenElement.module.scss';

import { GrDiamond } from 'react-icons/gr';
import { IoIosEye } from 'react-icons/io';
import moment from 'moment';

import { useCollectionContext } from '../../../scripts/CollectionContext';
import { TokenData, parseDate, formatEtherValue } from '../../../scripts/utils/Aux';
import TokenThumbnail from '../../TokenThumbnail';

interface Props {
  token: TokenData;
  popupCallback: () => void;
}

const UserTokenElement = ({ token, popupCallback }: Props) => {
  const tokenId = Number(token.tokenId);

  const { userWallet, handleSelectedToken, diamondHandsTimeFrame } = useCollectionContext();

  const tokenCheckboxLabel = `${userWallet.selectedTokens.includes(tokenId) ? 'Deselect' : 'Select'} token #${tokenId}`;

  const isDiamondHandsHolderToken = (ownershipStartTimestamp: number) =>
    diamondHandsTimeFrame === undefined
      ? false
      : ownershipStartTimestamp + diamondHandsTimeFrame < Date.now() / 1000;

  return (
    <li className={styles.tokenListElement}>
      <input
        type="checkbox"
        checked={userWallet.selectedTokens.includes(tokenId)}
        disabled={token.tokenBalance === 0n}
        onChange={() => handleSelectedToken(tokenId)}
        aria-label={token.tokenBalance === 0n ? 'This token has nothing to withdraw' : tokenCheckboxLabel}
      />
      <TokenThumbnail tokenId={tokenId} callback={popupCallback} className={styles.hideable} />
      <button className={styles.tokenId} onClick={popupCallback}>
        #{tokenId}
        <IoIosEye />
      </button>
      <div className={styles.tokenBalance}>{formatEtherValue(token.tokenBalance)} ETH</div>
      <div className={styles.tokenOwnerSince} title={parseDate(token.ownershipStartTimestamp)}>
        {isDiamondHandsHolderToken(Number(token.ownershipStartTimestamp)) && <GrDiamond />}
        {moment(Number(token.ownershipStartTimestamp) * 1000).fromNow()}
      </div>
    </li>
  );
};

export default UserTokenElement;
