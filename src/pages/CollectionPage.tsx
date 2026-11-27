import { Link, useParams } from 'react-router-dom';
import { useStore } from '../context/StoreContext.tsx';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';
import { ShopCatalogView } from './ShopPage.tsx';

export function CollectionPage() {
  const { slug = 'oud' } = useParams();
  const { categories } = useStore();

  const current = categories.find((c) => c.slug === slug);
  const title = current ? current.name : slug.replace(/-/g, ' ');
  const description =
    current?.description ||
    'Curated AUREMIST fragrance selection composed with transparent olfactory architecture.';

  useDocumentMeta({
    title: `${title} Collection — AUREMIST Perfumery`,
    description,
  });

  return (
    <div>
      {/* Collection Switcher Bar */}
      <div className="bg-[#FFFCF7] border-b border-[#E6DDD0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center gap-2 overflow-x-auto">
          {categories
            .filter((c) => c.isVisible)
            .map((cat) => (
              <Link
                key={cat.id}
                to={`/collections/${cat.slug}`}
                className={`px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  cat.slug === slug
                    ? 'bg-[#422638] text-[#FFFCF7] border-[#422638]'
                    : 'bg-[#F7F3EB] text-[#252321] border-[#E6DDD0] hover:border-[#B39A68]'
                }`}
              >
                {cat.name}
              </Link>
            ))}
        </div>
      </div>

      <ShopCatalogView collectionSlug={slug} pageTitle={title} pageSubtitle={description} />
    </div>
  );
}
