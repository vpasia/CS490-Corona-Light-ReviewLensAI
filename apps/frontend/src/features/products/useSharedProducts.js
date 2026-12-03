import { useContext } from 'react';

import { ProductsContext } from './productsContext.js';

export function useSharedProducts() {
  const context = useContext(ProductsContext);
  if (!context) {
    throw new Error('useSharedProducts must be used inside a ProductsProvider.');
  }
  return context;
}
