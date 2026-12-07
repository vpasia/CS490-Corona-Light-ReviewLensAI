import { useState } from 'react';
import { Link } from 'react-router';

import { Button } from '@/components/ui/button';

import { useAuth } from '../auth/useAuth.js';
import CreateComparisonForm from '../comparisons/CreateComparisonForm.jsx';
import SavedComparisonsList from '../comparisons/SavedComparisonsList.jsx';
import { useComparisons } from '../comparisons/useComparisons.js';
import AddProductForm from './AddProductForm.jsx';
import ProductList from './ProductList.jsx';
import { useSharedProducts } from './useSharedProducts.js';

export default function HomePage() {
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const [saved, setSaved] = useState(null);
  const { user, logout } = useAuth();
  const { status, products, error, refresh, retry } = useSharedProducts();
  const comparisons = useComparisons();

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-8 px-4 py-12">
      <h1 className="text-2xl font-semibold text-[#1F1F1F]">
        What product do you want to analyze?
      </h1>

      <AddProductForm onProductAdded={refresh} />

      <section aria-labelledby="products-heading" className="flex flex-col gap-4">
        <h2 id="products-heading" className="text-lg font-semibold text-[#1F1F1F]">
          Your products
        </h2>
        <ProductList status={status} products={products} error={error} onRetry={retry} />
      </section>

      <section aria-labelledby="comparisons-heading" className="flex flex-col gap-3">
        <h2 id="comparisons-heading" className="text-lg font-semibold text-[#1F1F1F]">
          Comparisons
        </h2>
        {status === 'ready' && products.length < 2 && (
          <p className="text-sm text-[#6B6B6B]">Add another analysis to create a comparison.</p>
        )}
        {status === 'ready' && products.length >= 2 && (
          <Button type="button" className="self-start" onClick={() => setComparisonOpen(true)}>
            Create comparison
          </Button>
        )}
        {saved && (
          <p role="status" className="text-sm text-[#16A34A]">
            Saved “{saved.name}”.{' '}
            <Link
              to={`/comparisons/${encodeURIComponent(saved.comparisonId)}`}
              className="text-[#4F46E5] hover:underline"
            >
              Open comparison
            </Link>
          </p>
        )}
        <SavedComparisonsList
          status={comparisons.status}
          comparisons={comparisons.comparisons}
          errorMessage={comparisons.errorMessage}
          onRetry={comparisons.retry}
          products={products}
        />
      </section>
      {comparisonOpen && (
        <CreateComparisonForm
          products={products}
          onClose={() => setComparisonOpen(false)}
          onSaved={(saved) => {
            setComparisonOpen(false);
            setSaved(saved);
            comparisons.refresh();
          }}
        />
      )}

      <div className="flex items-center gap-4 text-sm text-[#6B6B6B]">
        <span>Signed in as {user.email}</span>
        <Button variant="outline" className="h-10 px-4" onClick={() => logout()}>
          Sign out
        </Button>
      </div>
    </main>
  );
}
