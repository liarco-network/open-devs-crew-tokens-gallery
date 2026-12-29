import InlineIcon from '../../InlineIcon';
import { ReactNode } from 'react';

import AdvancedLink from '../AdvancedLink';

import EtherscanLogo from '../../../assets/images/icons/opensea.svg?raw';

interface Props {
  address: string;
  children?: ReactNode;
}

const AddressLinkOpenSea = ({ address, children }: Props) => {
  return <AdvancedLink href={`https://opensea.io/${address}`} target="_blank" title="View on OpenSea">
    {children === undefined ? <InlineIcon markup={EtherscanLogo} /> : children}
  </AdvancedLink>;
};

export default AddressLinkOpenSea;
