import { useEffect, useState } from 'react';

export function useSearch(query: string) {
  const [value, setValue] = useState(query);
  useEffect(() => {
    const timer = setTimeout(() => setValue(query), 200);
    return () => clearTimeout(timer);
  }, [query]);
  return value;
}
