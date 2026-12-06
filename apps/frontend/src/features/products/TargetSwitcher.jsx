import { useContext } from 'react';
import { useNavigate } from 'react-router';

import { ProductsContext } from './productsContext.js';
import { useProducts } from './useProducts.js';

// Lets the user move between their own products from inside the workspace.
function TargetSwitcherView({ currentProductId, status, products }) {
  const navigate = useNavigate();

  const options = Array.isArray(products) ? products : [];
  const hasCurrent = options.some((product) => product.productId === currentProductId);

  if (status !== 'ready' || options.length < 2 || !hasCurrent) {
    return null;
  }

  function handleChange(event) {
    navigate(`/products/${encodeURIComponent(event.target.value)}/overview`);
  }

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="target-switcher" className="text-sm font-medium text-[#1F1F1F]">
        Active product
      </label>
      <select
        id="target-switcher"
        value={currentProductId}
        onChange={handleChange}
        className="h-10 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 text-sm text-[#1F1F1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
      >
        {options.map((product) => (
          <option key={product.productId} value={product.productId}>
            {product.productName}
          </option>
        ))}
      </select>
      <p className="text-xs text-[#6B6B6B]">
        Switching loads that product&apos;s reviews, import status, and questions.
      </p>
    </div>
  );
}

// Outside the app shell, retain the original standalone behavior used by isolated consumers/tests.
function StandaloneTargetSwitcher({ currentProductId }) {
  const { status, products } = useProducts();

  return (
    <TargetSwitcherView currentProductId={currentProductId} status={status} products={products} />
  );
}

// Inside AppShell, use the same product list as the sidebar.
export default function TargetSwitcher({ currentProductId }) {
  const shared = useContext(ProductsContext);

  if (shared) {
    return (
      <TargetSwitcherView
        currentProductId={currentProductId}
        status={shared.status}
        products={shared.products}
      />
    );
  }

  return <StandaloneTargetSwitcher currentProductId={currentProductId} />;
}
