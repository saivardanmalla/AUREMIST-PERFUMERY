import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Minus, Plus, ZoomIn, X } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { SafeImage } from '../components/SafeImage.tsx';
import { useStore } from '../context/StoreContext.tsx';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';
import { formatPkr, getEffectiveUnitPrice } from '../lib/commerceLogic.ts';

export function ProductDetailPage() {
  const { slug } = useParams();
  const { products, inventoryMap, addToCart, setBagOpen, loading } = useStore();

  const product = useMemo(
    () => products.find((p) => p.slug === slug && p.isActive) || null,
    [products, slug],
  );

  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [selectedImageIdx, setSelectedImageIdx] = useState<number>(0);
  const [quantity, setQuantity] = useState<number>(1);
  const [zoomOpen, setZoomOpen] = useState(false);

  useEffect(() => {
    if (product && product.variants.length > 0) {
      setSelectedVariantId(product.variants[0].id);
      setSelectedImageIdx(0);
      setQuantity(1);
    }
  }, [product?.id]);

  const selectedVariant = useMemo(() => {
    if (!product) return null;
    return product.variants.find((v) => v.id === selectedVariantId) || product.variants[0] || null;
  }, [product, selectedVariantId]);

  const liveStock = selectedVariant
    ? (inventoryMap[selectedVariant.id]?.stock ?? selectedVariant.stock)
    : 0;

  const effectivePrice = selectedVariant
    ? getEffectiveUnitPrice(selectedVariant.pricePkr, selectedVariant.salePricePkr)
    : 0;

  const hasSale =
    selectedVariant &&
    typeof selectedVariant.salePricePkr === 'number' &&
    selectedVariant.salePricePkr > 0 &&
    selectedVariant.salePricePkr < selectedVariant.pricePkr;

  const jsonLd = useMemo(() => {
    if (!product || !selectedVariant) return null;
    return {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${window.location.origin}/` },
            { '@type': 'ListItem', position: 2, name: 'Shop', item: `${window.location.origin}/shop` },
            {
              '@type': 'ListItem',
              position: 3,
              name: product.name,
              item: `${window.location.origin}/products/${product.slug}`,
            },
          ],
        },
        {
          '@type': 'Product',
          name: product.name,
          sku: selectedVariant.sku,
          description: product.description,
          category: product.fragranceFamily,
          brand: { '@type': 'Brand', name: 'AUREMIST Perfumery' },
          offers: {
            '@type': 'Offer',
            priceCurrency: 'PKR',
            price: String(effectivePrice),
            availability:
              liveStock > 0
                ? 'https://schema.org/InStock'
                : 'https://schema.org/OutOfStock',
          },
        },
      ],
    };
  }, [effectivePrice, liveStock, product, selectedVariant]);

  useDocumentMeta({
    title: product ? `${product.name} — AUREMIST Perfumery` : 'Fragrance — AUREMIST Perfumery',
    description:
      product?.description ||
      'Explore AUREMIST Perfumery fragrance notes, bottle sizes, and PKR pricing.',
    jsonLd,
  });

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-6 aspect-[4/3] bg-[#E6DDD0] animate-pulse" />
        <div className="lg:col-span-6 space-y-4">
          <div className="h-10 w-2/3 bg-[#E6DDD0] animate-pulse" />
          <div className="h-24 w-full bg-[#E6DDD0] animate-pulse" />
        </div>
      </div>
    );
  }

  if (!product || !selectedVariant) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-serif text-4xl text-[#252321]">Fragrance Not Found</h1>
        <p className="text-sm text-[#57514C]">
          The requested fragrance may have been archived or moved.
        </p>
        <Link
          to="/shop"
          className="inline-block px-6 py-3 bg-[#422638] text-[#FFFCF7] text-xs font-medium tracking-wide"
        >
          Return to Catalogue
        </Link>
      </div>
    );
  }

  const activeImage = product.images[selectedImageIdx] || product.images[0] || '';

  const handleVariantChange = (variantId: string) => {
    setSelectedVariantId(variantId);
    setQuantity(1);
  };

  const handleAddToCart = () => {
    if (liveStock <= 0) return;
    const res = addToCart(product.id, selectedVariant.id, quantity);
    if (res.ok) {
      setBagOpen(true);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#57514C] pb-6">
        <Link to="/" className="hover:text-[#252321]">
          Home
        </Link>
        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        <Link to="/shop" className="hover:text-[#252321]">
          Shop
        </Link>
        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        <span className="text-[#252321] font-medium">{product.name}</span>
      </nav>

      {/* Main Split: Gallery Left, Contiguous Purchase Module Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        {/* Image Gallery */}
        <div className="lg:col-span-6 space-y-4 lg:sticky lg:top-24">
          <div className="relative aspect-[4/3] bg-[#FFFCF7] border border-[#E6DDD0] overflow-hidden group">
            <SafeImage
              src={activeImage}
              alt={`${product.name} ${selectedVariant.sizeLabel} bottle`}
              fallbackTitle={product.name}
              loading="eager"
              className="w-full h-full object-cover"
            />
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              aria-label="Inspect full size bottle photograph"
              className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#FFFCF7]/90 border border-[#D4C7B4] text-xs font-medium text-[#252321] hover:bg-[#FFFCF7]"
            >
              <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Zoom</span>
            </button>
          </div>

          {product.images.length > 1 && (
            <div className="flex items-center gap-3">
              {product.images.map((imgUrl, idx) => (
                <button
                  key={`${product.id}-img-${idx}`}
                  type="button"
                  onClick={() => setSelectedImageIdx(idx)}
                  aria-label={`View image ${idx + 1} of ${product.name}`}
                  className={`w-24 aspect-[4/3] overflow-hidden border transition-colors ${
                    idx === selectedImageIdx
                      ? 'border-[#422638]'
                      : 'border-[#E6DDD0] opacity-75 hover:opacity-100'
                  }`}
                >
                  <SafeImage
                    src={imgUrl}
                    alt={`${product.name} view ${idx + 1}`}
                    fallbackTitle={product.name}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Contiguous Purchase Module */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-2 pb-5 border-b border-[#E6DDD0]">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#57514C]">
              <span>{product.fragranceFamily}</span>
              <span aria-hidden="true">·</span>
              <span>{product.concentration}</span>
              <span aria-hidden="true">·</span>
              <span>{product.audience}</span>
              {product.isDemo && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#7A6338]">Demonstration Catalogue</span>
                </>
              )}
            </div>

            <h1 className="font-serif text-4xl sm:text-5xl text-[#252321]">{product.name}</h1>
            <p className="text-base text-[#57514C]">{product.subtitle}</p>
            <p className="text-xs font-mono text-[#57514C] pt-1">SKU: {selectedVariant.sku}</p>
          </div>

          {/* Live Variant Price & Stock */}
          <div className="flex items-baseline justify-between gap-4">
            <div className="flex items-baseline gap-3 tabular-nums">
              <span className="text-2xl font-semibold text-[#252321]">
                {formatPkr(effectivePrice)}
              </span>
              {hasSale && (
                <span className="text-base text-[#8A8178] line-through">
                  {formatPkr(selectedVariant.pricePkr)}
                </span>
              )}
            </div>
            <span
              className={`text-xs font-medium tabular-nums ${
                liveStock > 5
                  ? 'text-[#252321]'
                  : liveStock > 0
                    ? 'text-[#7A6338]'
                    : 'text-[#991B1B]'
              }`}
            >
              {liveStock > 5
                ? `In Stock (${liveStock} available)`
                : liveStock > 0
                  ? `Low Stock (${liveStock} remaining)`
                  : 'Currently Out of Stock'}
            </span>
          </div>

          {/* Bottle Size Selector */}
          <div className="space-y-2.5">
            <span className="block text-xs font-medium text-[#57514C]">Select Bottle Size</span>
            <div className="flex flex-wrap gap-3">
              {product.variants.map((variant) => {
                const vStock = inventoryMap[variant.id]?.stock ?? variant.stock;
                const vPrice = getEffectiveUnitPrice(variant.pricePkr, variant.salePricePkr);
                const selected = variant.id === selectedVariant.id;
                return (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => handleVariantChange(variant.id)}
                    aria-pressed={selected}
                    className={`px-4 py-3 text-left border transition-colors min-w-[130px] ${
                      selected
                        ? 'bg-[#422638] text-[#FFFCF7] border-[#422638]'
                        : 'bg-[#FFFCF7] text-[#252321] border-[#D4C7B4] hover:border-[#422638]'
                    }`}
                  >
                    <div className="text-sm font-medium">{variant.sizeLabel}</div>
                    <div
                      className={`text-xs tabular-nums mt-0.5 ${
                        selected ? 'text-[#E6DDD0]' : 'text-[#57514C]'
                      }`}
                    >
                      {vStock > 0 ? formatPkr(vPrice) : 'Out of Stock'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quantity & Add to Cart */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 pt-1">
            <div className="inline-flex items-center justify-between border border-[#D4C7B4] bg-[#FFFCF7] sm:w-36">
              <button
                type="button"
                disabled={liveStock <= 0 || quantity <= 1}
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="p-3 text-[#252321] disabled:opacity-40 hover:bg-[#F7F3EB]"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="text-sm font-medium tabular-nums">{quantity}</span>
              <button
                type="button"
                disabled={liveStock <= 0 || quantity >= Math.min(liveStock, 10)}
                onClick={() => setQuantity((q) => Math.min(Math.min(liveStock, 10), q + 1))}
                aria-label="Increase quantity"
                className="p-3 text-[#252321] disabled:opacity-40 hover:bg-[#F7F3EB]"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={liveStock <= 0}
              onClick={handleAddToCart}
              className="flex-1 py-3.5 px-6 bg-[#422638] text-[#FFFCF7] text-sm font-medium tracking-wide hover:bg-[#331C2B] disabled:bg-[#9E958C] disabled:cursor-not-allowed transition-colors"
            >
              {liveStock > 0
                ? `Add to Bag — ${formatPkr(effectivePrice * quantity)}`
                : 'Variant Out of Stock'}
            </button>
          </div>

          {/* Description */}
          <div className="pt-4 border-t border-[#E6DDD0] space-y-3">
            <h2 className="font-serif text-2xl text-[#252321]">Composition Overview</h2>
            <p className="text-sm text-[#57514C] leading-relaxed">{product.description}</p>
          </div>

          {/* Three-Layer Olfactory Pyramid */}
          <div className="bg-[#FFFCF7] border border-[#E6DDD0] p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#E6DDD0] pb-3">
              <h2 className="font-serif text-2xl text-[#252321]">Olfactory Architecture</h2>
              <span className="text-xs text-[#7A6338]">{product.concentration}</span>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pb-3 border-b border-[#E6DDD0]">
                <div className="sm:col-span-4 text-xs font-medium text-[#422638] uppercase tracking-wider">
                  01. Top Notes
                </div>
                <div className="sm:col-span-8 text-sm text-[#252321]">
                  {product.topNotes.join(' · ')}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pb-3 border-b border-[#E6DDD0]">
                <div className="sm:col-span-4 text-xs font-medium text-[#422638] uppercase tracking-wider">
                  02. Heart Notes
                </div>
                <div className="sm:col-span-8 text-sm text-[#252321]">
                  {product.heartNotes.join(' · ')}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <div className="sm:col-span-4 text-xs font-medium text-[#422638] uppercase tracking-wider">
                  03. Base Notes
                </div>
                <div className="sm:col-span-8 text-sm text-[#252321]">
                  {product.baseNotes.join(' · ')}
                </div>
              </div>
            </div>
          </div>

          {/* Profile Specs Table */}
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-[#E6DDD0] pt-5 text-sm">
            <div>
              <dt className="text-xs text-[#57514C]">Recommended Season</dt>
              <dd className="font-medium text-[#252321] mt-0.5">{product.recommendedSeason}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#57514C]">Recommended Occasion</dt>
              <dd className="font-medium text-[#252321] mt-0.5">{product.recommendedOccasion}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#57514C]">Wear Profile</dt>
              <dd className="font-medium text-[#252321] mt-0.5">{product.longevity}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#57514C]">Projection & Sillage</dt>
              <dd className="font-medium text-[#252321] mt-0.5">{product.projection}</dd>
            </div>
          </dl>

          {/* Usage & Delivery Disclosures */}
          <div className="space-y-4 border-t border-[#E6DDD0] pt-5 text-sm text-[#57514C]">
            <div>
              <h3 className="font-serif text-lg text-[#252321] mb-1">Application & Storage</h3>
              <p className="leading-relaxed">{product.usageGuidance}</p>
            </div>
            <div>
              <h3 className="font-serif text-lg text-[#252321] mb-1">Delivery & Returns</h3>
              <p className="leading-relaxed">
                Available across supported delivery zones in Pakistan with Cash on Delivery (where
                eligible) or manual Easypaisa / JazzCash transfer. Review our{' '}
                <Link to="/shipping-delivery" className="text-[#422638] underline">
                  Shipping & Delivery
                </Link>{' '}
                and{' '}
                <Link to="/returns-refunds" className="text-[#422638] underline">
                  Returns Policy
                </Link>
                .
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Image Zoom Lightbox */}
      {zoomOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#252321]/85 flex items-center justify-center p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Enlarged product image"
          onClick={() => setZoomOpen(false)}
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            aria-label="Close zoom preview"
            className="fixed top-6 right-6 p-2 bg-[#FFFCF7] text-[#252321]"
          >
            <X className="w-5 h-5" />
          </button>
          <SafeImage
            src={activeImage}
            alt={product.name}
            fallbackTitle={product.name}
            className="max-h-[85vh] max-w-full object-contain border border-[#E6DDD0]"
          />
        </div>
      )}
    </div>
  );
}
