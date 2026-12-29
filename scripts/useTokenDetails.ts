import { useEffect, useState } from 'react';
import type { TokenData } from './utils/Aux';

// Resolve the open ID against the full list, independent of the current search.
export function useTokenDetails(tokens?: TokenData[]) {
  const [id, select] = useState<bigint>();
  const token = id === undefined ? undefined : tokens?.find((item) => item.tokenId === id);
  useEffect(() => {
    if (id !== undefined && !token) select(undefined);
  }, [id, token]);
  return { token, open: select, close: () => select(undefined) };
}
