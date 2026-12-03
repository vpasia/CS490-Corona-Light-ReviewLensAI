import { Link } from 'react-router';

import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const LOAD_ERROR_MESSAGE = 'We couldn’t load your products.';

function SidebarProducts({ status, products, activeProductId, onRetry, onNavigate }) {
  if (status === 'loading') {
    return (
      <div role="status" aria-label="Loading sidebar" className="flex flex-col gap-2">
        <div className="rounded-lg bg-white">
          <Skeleton className="h-9 w-full" />
        </div>
        <div className="rounded-lg bg-white">
          <Skeleton className="h-9 w-full" />
        </div>
        <div className="rounded-lg bg-white">
          <Skeleton className="h-9 w-full" />
        </div>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div role="alert" className="flex flex-col items-start gap-2 px-2 text-sm">
        <p className="text-[#DC2626]">{LOAD_ERROR_MESSAGE}</p>
        <Button variant="outline" className="h-8 px-3" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  }

  if (products.length === 0) {
    return <p className="px-2 text-sm text-[#6B6B6B]">Products you add will appear here.</p>;
  }

  return (
    <ul className="flex flex-col gap-1">
      {products.map((product) => {
        const isActive = product.productId === activeProductId;

        return (
          <li key={product.productId}>
            <Link
              to={`/products/${encodeURIComponent(product.productId)}/overview`}
              title={product.productName}
              aria-current={isActive ? 'page' : undefined}
              onClick={onNavigate}
              className={cn(
                'block truncate rounded-lg border px-3 py-2.5 text-sm hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]',
                isActive
                  ? 'border-[#E5E5E5] bg-white font-medium text-[#4F46E5]'
                  : 'border-transparent text-[#1F1F1F]',
              )}
            >
              {product.productName}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export default function AnalysisSidebar({
  status,
  products,
  activeProductId,
  onRetry,
  onNavigate,
}) {
  return (
    <div className="flex h-full flex-col gap-6 p-4">
      <Link
        to="/"
        onClick={onNavigate}
        className="rounded-lg px-2 text-xl font-semibold text-[#1F1F1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
      >
        ReviewLens
      </Link>

      <Link
        to="/"
        onClick={onNavigate}
        className={cn(buttonVariants({ variant: 'outline' }), 'h-10 w-full justify-center')}
      >
        New product
      </Link>

      <nav aria-label="Saved products" className="flex min-h-0 flex-1 flex-col gap-2">
        <h2 className="px-2 text-sm font-medium text-[#6B6B6B]">Products</h2>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <SidebarProducts
            status={status}
            products={products}
            activeProductId={activeProductId}
            onRetry={onRetry}
            onNavigate={onNavigate}
          />
        </div>
      </nav>
    </div>
  );
}
