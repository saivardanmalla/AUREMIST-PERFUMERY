import { Link } from 'react-router-dom';
import { formatPkr, getEffectiveUnitPrice } from '../lib/commerceLogic.ts';
import type { Product } from '../types/commerce.ts';
import { SafeImage } from './SafeImage.tsx';

export function ProductCard({ product }: { product: Product }) {
  const activeVariants = product.variants || [];
  const lowestPrice = activeVariants.reduce((min, v) => {
    const p = getEffectiveUnitPrice(v.pricePkr, v.salePricePkr);
    return p < min ? p : min;
  }, Infinity);

  const hasSale = activeVariants.some(
    (v) => typeof v.salePricePkr === 'number' && v.salePricePkr > 0 && v.salePricePkr < v.pricePkr,
  );
  const totalStock = activeVariants.reduce((sum, v) => sum + (v.stock || 0), 0);

  return (
    <article className="group flex flex-col bg-[#FFFCF7] border border-[#E6DDD0] transition-transform duration-200 hover:-translate-y-0.5">
      <Link
        to={`/products/${product.slug}`}
        className="block relative aspect-[4/3] overflow-hidden bg-[#F1E9DC]"
      >
        <SafeImage
          src={product.images[0] || ''}
          alt={`${product.name} — ${product.concentration}`}
          fallbackTitle={product.name}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      </Link>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-[#57514C]">
            <span>{product.fragranceFamily}</span>
            <span aria-hidden="true">·</span>
            <span>{product.concentration}</span>
            <span aria-hidden="true">·</span>
            <span>{product.audience}</span>
          </div>

          <h3 className="font-serif text-[22px] leading-snug text-[#252321]">
            <Link
              to={`/products/${product.slug}`}
              className="hover:text-[#422638] transition-colors"
            >
              {product.name}
            </Link>
          </h3>

          <p className="text-sm text-[#57514C] line-clamp-2 leading-relaxed">{product.subtitle}</p>
        </div>

        <div className="pt-3 border-t border-[#E6DDD0] flex items-center justify-between gap-3">
          <div className="text-sm font-medium tabular-nums text-[#252321]">
            {Number.isFinite(lowestPrice) ? (
              <span>
                {activeVariants.length > 1 ? 'From ' : ''}
                {formatPkr(lowestPrice)}
              </span>
            ) : (
              <span>Unavailable</span>
            )}
            {hasSale && (
              <span className="ml-2 text-xs text-[#7A6338] font-normal">Special Price</span>
            )}
          </div>

          <Link
            to={`/products/${product.slug}`}
            className="text-xs font-medium text-[#422638] hover:text-[#252321] border-b border-[#B39A68] pb-0.5 whitespace-nowrap shrink-0"
          >
            {totalStock > 0 ? 'View Details' : 'Out of Stock'}
          </Link>
        </div>
      </div>
    </article>
  );
}
