import { useMemo, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { ProductCard } from '../components/ProductCard.tsx';
import { useStore } from '../context/StoreContext.tsx';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';
import { formatPkr, getEffectiveUnitPrice } from '../lib/commerceLogic.ts';

type SortOption = 'featured' | 'newest' | 'price-asc' | 'price-desc';

interface ShopCatalogViewProps {
  collectionSlug?: string;
  pageTitle?: string;
  pageSubtitle?: string;
}

export function ShopCatalogView({
  collectionSlug,
  pageTitle = 'Fragrance Catalogue',
  pageSubtitle = 'Filter by olfactory family, concentration, bottle volume, audience, and PKR price range.',
}: ShopCatalogViewProps) {
  const { products, categories, loading } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const [queryText, setQueryText] = useState(searchParams.get('q') || '');
  const [selectedFamily, setSelectedFamily] = useState(searchParams.get('family') || 'all');
  const [selectedConcentration, setSelectedConcentration] = useState('all');
  const [selectedAudience, setSelectedAudience] = useState('all');
  const [selectedSize, setSelectedSize] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState(collectionSlug || 'all');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [maxPricePkr, setMaxPricePkr] = useState<number>(30000);
  const [sortBy, setSortBy] = useState<SortOption>(
    (searchParams.get('sort') as SortOption) || 'featured',
  );
  const [visibleCount, setVisibleCount] = useState(9);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const activeCategorySlug = collectionSlug || selectedCategory;

  const activeProducts = useMemo(() => products.filter((p) => p.isActive), [products]);

  const filterMeta = useMemo(() => {
    const families = Array.from(new Set(activeProducts.map((p) => p.fragranceFamily))).sort();
    const concentrations = Array.from(new Set(activeProducts.map((p) => p.concentration))).sort();
    const sizes = Array.from(
      new Set(activeProducts.flatMap((p) => p.variants.map((v) => v.sizeLabel))),
    ).sort();
    return { families, concentrations, sizes };
  }, [activeProducts]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const list = activeProducts.filter((product) => {
      if (activeCategorySlug !== 'all' && !product.categorySlugs.includes(activeCategorySlug)) {
        return false;
      }
      if (selectedFamily !== 'all' && product.fragranceFamily !== selectedFamily) {
        return false;
      }
      if (selectedConcentration !== 'all' && product.concentration !== selectedConcentration) {
        return false;
      }
      if (selectedAudience !== 'all' && product.audience !== selectedAudience) {
        return false;
      }
      if (selectedSize !== 'all' && !product.variants.some((v) => v.sizeLabel === selectedSize)) {
        return false;
      }
      const totalStock = product.variants.reduce((sum, v) => sum + (v.stock || 0), 0);
      if (inStockOnly && totalStock <= 0) {
        return false;
      }
      const minPrice = Math.min(
        ...product.variants.map((v) => getEffectiveUnitPrice(v.pricePkr, v.salePricePkr)),
      );
      if (minPrice > maxPricePkr) {
        return false;
      }
      if (q) {
        const hay = [
          product.name,
          product.subtitle,
          product.fragranceFamily,
          product.concentration,
          product.audience,
          ...product.categorySlugs,
          ...product.topNotes,
          ...product.heartNotes,
          ...product.baseNotes,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      const minA = Math.min(
        ...a.variants.map((v) => getEffectiveUnitPrice(v.pricePkr, v.salePricePkr)),
      );
      const minB = Math.min(
        ...b.variants.map((v) => getEffectiveUnitPrice(v.pricePkr, v.salePricePkr)),
      );
      if (sortBy === 'price-asc') return minA - minB;
      if (sortBy === 'price-desc') return minB - minA;
      if (sortBy === 'newest') return Number(b.isNewArrival) - Number(a.isNewArrival);
      return Number(b.isFeatured) - Number(a.isFeatured);
    });
    return sorted;
  }, [
    activeCategorySlug,
    activeProducts,
    inStockOnly,
    maxPricePkr,
    queryText,
    selectedAudience,
    selectedConcentration,
    selectedFamily,
    selectedSize,
    sortBy,
  ]);

  const clearFilters = () => {
    setQueryText('');
    setSelectedFamily('all');
    setSelectedConcentration('all');
    setSelectedAudience('all');
    setSelectedSize('all');
    if (!collectionSlug) setSelectedCategory('all');
    setInStockOnly(false);
    setMaxPricePkr(30000);
    setSortBy('featured');
    setSearchParams({});
  };

  const hasActiveFilters =
    queryText.trim() !== '' ||
    selectedFamily !== 'all' ||
    selectedConcentration !== 'all' ||
    selectedAudience !== 'all' ||
    selectedSize !== 'all' ||
    (!collectionSlug && selectedCategory !== 'all') ||
    inStockOnly ||
    maxPricePkr < 30000;

  const filterControls = (
    <div className="space-y-6">
      {!collectionSlug && (
        <div className="space-y-2">
          <label htmlFor="filter-category" className="block text-xs font-medium text-[#57514C]">
            Collection
          </label>
          <select
            id="filter-category"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full bg-[#FFFCF7] border border-[#D4C7B4] px-3 py-2 text-sm text-[#252321]"
          >
            <option value="all">All Collections</option>
            {categories
              .filter((c) => c.isVisible)
              .map((cat) => (
                <option key={cat.id} value={cat.slug}>
                  {cat.name}
                </option>
              ))}
          </select>
        </div>
      )}

      <div className="space-y-2">
        <label htmlFor="filter-family" className="block text-xs font-medium text-[#57514C]">
          Fragrance Family
        </label>
        <select
          id="filter-family"
          value={selectedFamily}
          onChange={(e) => setSelectedFamily(e.target.value)}
          className="w-full bg-[#FFFCF7] border border-[#D4C7B4] px-3 py-2 text-sm text-[#252321]"
        >
          <option value="all">All Families</option>
          {filterMeta.families.map((fam) => (
            <option key={fam} value={fam}>
              {fam}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        <label htmlFor="filter-concentration" className="block text-xs font-medium text-[#57514C]">
          Concentration
        </label>
        <select
          id="filter-concentration"
          value={selectedConcentration}
          onChange={(e) => setSelectedConcentration(e.target.value)}
          className="w-full bg-[#FFFCF7] border border-[#D4C7B4] px-3 py-2 text-sm text-[#252321]"
        >
          <option value="all">All Concentrations</option>
          {filterMeta.concentrations.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        <span className="block text-xs font-medium text-[#57514C]">Audience</span>
        <div className="grid grid-cols-2 gap-2">
          {['all', 'Unisex', 'Men', 'Women'].map((aud) => (
            <button
              key={aud}
              type="button"
              onClick={() => setSelectedAudience(aud)}
              className={`px-3 py-2 text-xs font-medium border transition-colors ${
                selectedAudience === aud
                  ? 'bg-[#422638] text-[#FFFCF7] border-[#422638]'
                  : 'bg-[#FFFCF7] text-[#252321] border-[#D4C7B4] hover:border-[#422638]'
              }`}
            >
              {aud === 'all' ? 'All' : aud}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <label htmlFor="filter-size" className="block text-xs font-medium text-[#57514C]">
          Bottle Size
        </label>
        <select
          id="filter-size"
          value={selectedSize}
          onChange={(e) => setSelectedSize(e.target.value)}
          className="w-full bg-[#FFFCF7] border border-[#D4C7B4] px-3 py-2 text-sm text-[#252321]"
        >
          <option value="all">Any Size</option>
          {filterMeta.sizes.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <label htmlFor="filter-price" className="font-medium text-[#57514C]">
            Max Starting Price
          </label>
          <span className="tabular-nums font-medium text-[#252321]">{formatPkr(maxPricePkr)}</span>
        </div>
        <input
          id="filter-price"
          type="range"
          min={6000}
          max={30000}
          step={1000}
          value={maxPricePkr}
          onChange={(e) => setMaxPricePkr(Number(e.target.value))}
          className="w-full accent-[#422638]"
        />
      </div>

      <label className="flex items-center gap-2.5 text-sm text-[#252321] cursor-pointer">
        <input
          type="checkbox"
          checked={inStockOnly}
          onChange={(e) => setInStockOnly(e.target.checked)}
          className="accent-[#422638] w-4 h-4"
        />
        <span>In stock only</span>
      </label>

      {hasActiveFilters && (
        <button
          type="button"
          onClick={clearFilters}
          className="w-full py-2.5 border border-[#252321] text-xs font-medium text-[#252321] hover:bg-[#E6DDD0] transition-colors"
        >
          Clear All Filters
        </button>
      )}
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
      <div className="pb-8 border-b border-[#E6DDD0] space-y-2">
        <p className="text-xs tracking-[0.14em] uppercase text-[#7A6338]">AUREMIST Catalogue</p>
        <h1 className="font-serif text-4xl sm:text-5xl text-[#252321]">{pageTitle}</h1>
        <p className="text-sm sm:text-base text-[#57514C] max-w-2xl">{pageSubtitle}</p>
      </div>

      {/* Search + Sort Toolbar */}
      <div className="py-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search
            className="w-4 h-4 text-[#57514C] absolute left-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search by perfume name, note, or family..."
            aria-label="Search fragrances"
            className="w-full pl-10 pr-4 py-2.5 bg-[#FFFCF7] border border-[#D4C7B4] text-sm text-[#252321] placeholder:text-[#8A8178]"
          />
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            className="lg:hidden inline-flex items-center gap-2 px-4 py-2.5 bg-[#FFFCF7] border border-[#D4C7B4] text-xs font-medium text-[#252321]"
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            <span>Filters</span>
          </button>

          <div className="flex items-center gap-2">
            <label htmlFor="sort-select" className="text-xs text-[#57514C] whitespace-nowrap">
              Sort by
            </label>
            <select
              id="sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="bg-[#FFFCF7] border border-[#D4C7B4] px-3 py-2 text-xs font-medium text-[#252321]"
            >
              <option value="featured">Featured</option>
              <option value="newest">Newest</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Desktop Filter Rail */}
        <aside className="hidden lg:block lg:col-span-3 bg-[#FFFCF7] border border-[#E6DDD0] p-6">
          <h2 className="font-serif text-xl text-[#252321] pb-4 mb-5 border-b border-[#E6DDD0]">
            Refine Selection
          </h2>
          {filterControls}
        </aside>

        {/* Product Grid */}
        <div className="lg:col-span-9 space-y-6">
          <p className="text-xs text-[#57514C] tabular-nums">
            Showing {Math.min(visibleCount, filtered.length)} of {filtered.length} fragrance(s)
          </p>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="bg-[#FFFCF7] border border-[#E6DDD0] h-96 animate-pulse" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="bg-[#FFFCF7] border border-[#E6DDD0] p-12 text-center space-y-4">
              <h2 className="font-serif text-2xl text-[#252321]">No matching fragrances found</h2>
              <p className="text-sm text-[#57514C] max-w-md mx-auto">
                Try broadening your search terms, adjusting the price slider, or resetting the active
                filters.
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="px-6 py-2.5 bg-[#422638] text-[#FFFCF7] text-xs font-medium tracking-wide hover:bg-[#331C2B] transition-colors"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filtered.slice(0, visibleCount).map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>

              {visibleCount < filtered.length && (
                <div className="pt-4 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((c) => c + 6)}
                    className="px-8 py-3 border border-[#252321] text-xs font-medium tracking-wide text-[#252321] hover:bg-[#E6DDD0] transition-colors"
                  >
                    Load More Fragrances
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {mobileFiltersOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Filter fragrances"
        >
          <div
            className="fixed inset-0 bg-[#252321]/40"
            onClick={() => setMobileFiltersOpen(false)}
          />
          <div className="relative w-80 max-w-full bg-[#FFFCF7] h-full overflow-y-auto p-6 border-r border-[#E6DDD0]">
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-[#E6DDD0]">
              <h2 className="font-serif text-2xl text-[#252321]">Filters</h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label="Close filters"
                className="p-2 text-[#57514C]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {filterControls}
          </div>
        </div>
      )}
    </div>
  );
}

export function ShopPage() {
  useDocumentMeta({
    title: 'Shop Fragrances — AUREMIST Perfumery',
    description:
      'Browse the AUREMIST Perfumery catalogue in PKR. Filter by Oud, Floral, Woody, Fresh, concentration, bottle size, and stock availability.',
  });

  return <ShopCatalogView />;
}
