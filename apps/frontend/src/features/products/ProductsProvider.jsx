import { ProductsContext } from './productsContext.js';
import { useProducts } from './useProducts.js';

// Holds the signed-in user's product list once, so the sidebar and the Home page always show
// the same data. Anything that changes the list calls refresh() and both update together.
export default function ProductsProvider({ children }) {
  const value = useProducts();

  return <ProductsContext.Provider value={value}>{children}</ProductsContext.Provider>;
}
