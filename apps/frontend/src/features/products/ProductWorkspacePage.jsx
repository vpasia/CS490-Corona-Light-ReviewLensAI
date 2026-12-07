import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api.js';

import AskPanel from './AskPanel.jsx';
import DeleteProductButton from './DeleteProductButton.jsx';
import EditableProductTitle from './EditableProductTitle.jsx';
import ImportReviewsPanel from './ImportReviewsPanel.jsx';
import IngestionStatusCard from './IngestionStatusCard.jsx';
import ReviewSummaryCard from './ReviewSummaryCard.jsx';
import SavedReviewsList from './SavedReviewsList.jsx';
import SaveAsDialog from './SaveAsDialog.jsx';
import TargetSwitcher from './TargetSwitcher.jsx';
import { useAskQuestion } from './useAskQuestion.js';
import { useImportReviews } from './useImportReviews.js';
import { useIngestionStatus } from './useIngestionStatus.js';
import { useProduct } from './useProduct.js';
import { useReviews } from './useReviews.js';
import ExportMarkdownButton from './ExportMarkdownButton.jsx';

const PLATFORM_LABELS = { amazon: 'Amazon' };
const LOAD_ERROR_MESSAGE = 'We couldn’t load this product right now. Please try again.';

function BackLink() {
  return (
    <Link to="/" className="text-sm text-[#4F46E5] hover:underline">
      Back to your products
    </Link>
  );
}

function ProductWorkspace({ productId }) {
  const navigate = useNavigate();
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const { status, product, error, retry, refresh } = useProduct(productId);
  const importer = useImportReviews(productId);
  const reviews = useReviews(productId);
  const ingestion = useIngestionStatus(productId);
  const asker = useAskQuestion(productId);
  const [clearHistoryStatus, setClearHistoryStatus] = useState('idle');
  const [clearHistoryError, setClearHistoryError] = useState('');

  const canRefresh =
    Boolean(product?.privateDataset) ||
    ['ready', 'expired'].includes(reviews.datasetStatus) ||
    importer.refresh;

  async function handleImport() {
    const succeeded = await importer.start(canRefresh);
    ingestion.reload();
    if (succeeded) {
      asker.reset();
      reviews.reload();
    }
  }

  async function handleClearHistory() {
    setClearHistoryStatus('loading');
    setClearHistoryError('');

    const succeeded = await asker.clearHistory();

    setClearHistoryStatus(succeeded ? 'success' : 'error');

    if (!succeeded) {
      setClearHistoryError('Could not clear Q&A history. Please try again.');
    }

    return succeeded;
  }

  if (status === 'loading') {
    return (
      <main className="mx-auto flex max-w-2xl flex-col gap-8 px-4 py-12">
        <div role="status" aria-label="Loading product" className="flex flex-col gap-4">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-40 w-full" />
        </div>
      </main>
    );
  }

  if (status === 'notFound') {
    return (
      <main className="mx-auto flex max-w-2xl flex-col gap-8 px-4 py-12">
        <EmptyState
          title="Product not found"
          description="This product doesn’t exist or isn’t in your account."
          action={<BackLink />}
        />
      </main>
    );
  }

  if (status === 'error') {
    const message = error instanceof ApiError ? error.message : LOAD_ERROR_MESSAGE;
    return (
      <main className="mx-auto flex max-w-2xl flex-col gap-8 px-4 py-12">
        <ErrorState message={message} onRetry={retry} />
        <BackLink />
      </main>
    );
  }

  const isWebLink = /^https?:\/\//i.test(product.amazonUrl);

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-8 px-4 py-12">
      <BackLink />

      <header className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-4">
          <EditableProductTitle product={product} onRenamed={refresh} />
          {reviews.datasetStatus === 'ready' && (
            <Button type="button" variant="outline" onClick={() => setSaveAsOpen(true)}>
              Save as
            </Button>
          )}
        </div>
        <p className="text-sm text-[#6B6B6B]">
          Platform: {PLATFORM_LABELS[product.platform] ?? product.platform}
        </p>
        <p className="truncate text-sm text-[#6B6B6B]">
          Source:{' '}
          {isWebLink ? (
            <a
              href={product.amazonUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#4F46E5] hover:underline"
            >
              {product.amazonUrl}
            </a>
          ) : (
            product.amazonUrl
          )}
        </p>
      </header>

      {saveAsOpen && (
        <SaveAsDialog
          productId={productId}
          productName={product.productName}
          onClose={() => setSaveAsOpen(false)}
          onSaved={(newId) => {
            setSaveAsOpen(false);
            navigate(`/products/${newId}/overview`);
          }}
        />
      )}

      <TargetSwitcher currentProductId={productId} />

      <ImportReviewsPanel
        status={importer.status}
        canRefresh={canRefresh}
        refreshing={importer.refresh}
        importedCount={importer.importedCount}
        reused={importer.reused}
        reviewCount={importer.reviewCount}
        errorMessage={importer.errorMessage}
        onImport={handleImport}
      />

      <IngestionStatusCard
        status={ingestion.status}
        latestRun={ingestion.latestRun}
        errorMessage={ingestion.errorMessage}
        onRetry={ingestion.reload}
      />

      {reviews.status === 'ready' && reviews.datasetStatus === 'ready' && (
        <ReviewSummaryCard
          reviews={reviews.reviews}
          summary={reviews.summary}
          productName={product.productName}
        />
      )}

      <SavedReviewsList
        status={reviews.status}
        datasetStatus={reviews.datasetStatus}
        reviews={reviews.reviews}
        errorMessage={reviews.errorMessage}
        onRetry={reviews.reload}
      />

      <AskPanel
        productName={product.productName}
        reviewsStatus={reviews.status}
        reviewCount={reviews.reviews.length}
        status={asker.status}
        question={asker.question}
        answer={asker.answer}
        evidence={asker.evidence}
        matchingReviewIds={asker.matchingReviewIds}
        reviews={reviews.reviews}
        errorMessage={asker.errorMessage}
        onAsk={asker.ask}
        history={asker.history}
        historyStatus={asker.historyStatus}
        onRetryHistory={asker.reloadHistory}
        currentDatasetVersion={reviews.datasetVersion}
        onClearHistory={handleClearHistory}
        clearHistoryStatus={clearHistoryStatus}
        clearHistoryError={clearHistoryError}
      />

      {reviews.status === 'ready' && reviews.datasetStatus === 'ready' && asker.historyStatus !== 'loading' && (
        <ExportMarkdownButton product={product} reviews={reviews.reviews} history={asker.history || []} />
      )}

      <DeleteProductButton product={product} />
    </main>
  );
}

export default function ProductWorkspacePage() {
  const { productId } = useParams();

  return <ProductWorkspace key={productId} productId={productId} />;
}
