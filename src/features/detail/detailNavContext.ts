import { createContext, useContext } from 'react';
import type { DetailTarget } from '@/features/detail/types';

export const DetailNavContext = createContext<((target: DetailTarget) => void) | null>(null);

export function useOptionalOpenDetail() {
  return useContext(DetailNavContext);
}
