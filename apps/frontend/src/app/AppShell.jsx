import { Menu } from 'lucide-react';
import { useState } from 'react';
import { Outlet, useMatch } from 'react-router';

import { Button } from '@/components/ui/button';

import AnalysisSidebar from '../features/products/AnalysisSidebar.jsx';
import ProductsProvider from '../features/products/ProductsProvider.jsx';
import { useSharedProducts } from '../features/products/useSharedProducts.js';

function ShellLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { status, products, retry } = useSharedProducts();
  // A layout route cannot read its child route's params, so match the URL directly.
  const match = useMatch('/products/:productId/*');
  const activeProductId = match?.params.productId ?? null;

  function closeMenu() {
    setMenuOpen(false);
  }

  // The handler lives on the outer wrapper so Escape works whether focus is on the Menu button
  // or inside the sidebar.
  return (
    <div
      className="flex min-h-screen flex-col bg-white md:flex-row"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          closeMenu();
        }
      }}
    >
      <header className="flex h-14 items-center gap-2 border-b border-[#E5E5E5] px-4 md:hidden">
        <Button
          variant="ghost"
          className="h-10 w-10 px-0"
          aria-label="Menu"
          title="Menu"
          aria-expanded={menuOpen}
          aria-controls="app-sidebar"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <Menu aria-hidden="true" />
        </Button>
        <span className="text-lg font-semibold text-[#1F1F1F]">ReviewLens</span>
      </header>

      {menuOpen && (
        <button
          type="button"
          aria-label="Close menu"
          onClick={closeMenu}
          className="fixed inset-0 z-30 bg-black/30 md:hidden"
        />
      )}

      <aside
        id="app-sidebar"
        aria-label="Sidebar"
        className={`${
          menuOpen ? 'fixed inset-y-0 left-0 z-40 flex w-72' : 'hidden'
        } flex-col border-r border-[#E5E5E5] bg-[#F7F7F8] md:sticky md:top-0 md:z-auto md:flex md:h-screen md:w-64 md:shrink-0`}
      >
        <AnalysisSidebar
          status={status}
          products={products}
          activeProductId={activeProductId}
          onRetry={retry}
          onNavigate={closeMenu}
        />
      </aside>

      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  );
}

export default function AppShell() {
  return (
    <ProductsProvider>
      <ShellLayout />
    </ProductsProvider>
  );
}
