import { useContext, useState } from 'react';
import { useNavigate } from 'react-router';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

import { ProductsContext } from './productsContext.js';
import { useDeleteProduct } from './useDeleteProduct.js';

export default function DeleteProductButton({ product }) {
  const navigate = useNavigate();
  // Read the shared list directly (not through useSharedProducts) so this still works when the
  // page is rendered without the app shell. Inside the app the sidebar list is refreshed.
  const sharedProducts = useContext(ProductsContext);
  const { status, errorMessage, remove, reset } = useDeleteProduct();
  const [open, setOpen] = useState(false);

  function handleCancel() {
    setOpen(false);
    reset();
  }

  async function handleConfirm() {
    const deleted = await remove(product.productId);
    if (deleted) {
      sharedProducts?.refresh();
      navigate('/', { replace: true });
    }
  }

  return (
    <section
      aria-labelledby="remove-product-heading"
      className="flex flex-col gap-3 rounded-lg border border-[#E5E5E5] p-6"
    >
      <div className="flex flex-col gap-1">
        <h2 id="remove-product-heading" className="text-lg font-semibold text-[#1F1F1F]">
          Remove this product
        </h2>
        <p className="text-sm text-[#6B6B6B]">
          Deleting removes it from your account along with its import history.
        </p>
      </div>

      <Button variant="outline" className="h-10 w-fit px-4" onClick={() => setOpen(true)}>
        Delete product
      </Button>

      <ConfirmDialog
        open={open}
        title={`Delete \u201C${product.productName}\u201D?`}
        description={
          'This removes it from your account along with its import history. This can\u2019t be undone.'
        }
        loading={status === 'loading'}
        errorMessage={errorMessage}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </section>
  );
}
