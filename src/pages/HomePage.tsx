import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ProductCard } from '../components/ProductCard.tsx';
import { SafeImage } from '../components/SafeImage.tsx';
import { useStore } from '../context/StoreContext.tsx';
import { ASSET_IMAGES } from '../data/seedData.ts';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';

export function HomePage() {
  const { products, categories, loading } = useStore();

  useDocumentMeta({
    title: 'AUREMIST Perfumery — Find the Notes That Feel Like You',
    description:
      'Discover curated luxury perfumes in Pakistan. Shop Oud, Floral, Woody, and Fresh compositions in PKR with Cash on Delivery, Easypaisa, and JazzCash.',
  });

  const activeProducts = products.filter((p) => p.isActive);
  const featuredProducts = activeProducts.filter((p) => p.isFeatured).slice(0, 3);
  const newArrivals = activeProducts.filter((p) => p.isNewArrival).slice(0, 3);
  const visibleCollections = categories.filter((c) => c.isVisible).slice(0, 4);

  return (
    <div>
      {/* Section 1: Asymmetric Editorial Campaign Hero */}
      <section className="border-b border-[#E6DDD0] bg-[#FFFCF7]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
            <p className="text-xs tracking-[0.16em] uppercase text-[#7A6338]">
              AUREMIST Perfumery · Pakistan
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl lg:text-[56px] leading-[1.08] text-[#252321]">
              Find the notes that feel like you.
            </h1>
            <p className="text-base text-[#57514C] leading-relaxed max-w-md">
              Small-batch olfactory compositions structured around clear top, heart, and base
              accords. Explore our demonstration fragrance line priced transparently in PKR.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                to="/shop"
                className="inline-flex items-center gap-2.5 px-7 py-3.5 bg-[#422638] text-[#FFFCF7] text-sm font-medium tracking-wide hover:bg-[#331C2B] transition-colors whitespace-nowrap"
              >
                <span>Shop Collection</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to="/collections/gifts"
                className="inline-flex items-center gap-2 px-5 py-3.5 border border-[#D4C7B4] text-[#252321] text-sm font-medium hover:bg-[#F7F3EB] transition-colors whitespace-nowrap"
              >
                Explore Gift Coffrets
              </Link>
            </div>
            <div className="pt-6 border-t border-[#E6DDD0] flex flex-wrap gap-x-6 gap-y-2 text-xs text-[#57514C]">
              <span>Cash on Delivery (Eligible Zones)</span>
              <span aria-hidden="true">·</span>
              <span>Easypaisa & JazzCash</span>
              <span aria-hidden="true">·</span>
              <span>Guest Checkout</span>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="h-full min-h-[300px] lg:min-h-[460px] bg-[#E6DDD0] overflow-hidden border border-[#E6DDD0]">
              <SafeImage
                src={ASSET_IMAGES.heroCampaign}
                alt="AUREMIST Perfumery signature amber glass flacon on raw travertine stone beside agarwood and bergamot"
                fallbackTitle="AUREMIST Signature Campaign"
                loading="eager"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Featured Fragrances (3-Column Editorial Grid) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[#E6DDD0]">
          <div className="space-y-1.5">
            <p className="text-xs tracking-[0.14em] uppercase text-[#7A6338]">Signature Selection</p>
            <h2 className="font-serif text-3xl sm:text-4xl text-[#252321]">Featured Perfumes</h2>
          </div>
          <Link
            to="/shop"
            className="text-sm font-medium text-[#422638] hover:text-[#252321] border-b border-[#B39A68] pb-0.5 self-start sm:self-auto whitespace-nowrap"
          >
            View All Fragrances
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-7 pt-8">
            {[1, 2, 3].map((n) => (
              <div key={n} className="bg-[#FFFCF7] border border-[#E6DDD0] h-96 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-7 pt-8">
            {featuredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* Section 3: Curated Olfactory Collections (Asymmetric Architectural Band) */}
      <section className="bg-[#FFFCF7] border-y border-[#E6DDD0] py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-xl space-y-2 pb-10">
            <p className="text-xs tracking-[0.14em] uppercase text-[#7A6338]">Olfactory Families</p>
            <h2 className="font-serif text-3xl sm:text-4xl text-[#252321]">
              Curated by Scent Architecture
            </h2>
            <p className="text-sm text-[#57514C] leading-relaxed">
              Navigate directly by dominant accord—from smoked evening oud to sunlit citrus suited
              for warm afternoons across Pakistan.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {visibleCollections.map((cat) => (
              <Link
                key={cat.id}
                to={`/collections/${cat.slug}`}
                className="group block border border-[#E6DDD0] bg-[#F7F3EB] hover:border-[#B39A68] transition-colors"
              >
                <div className="aspect-[4/3] overflow-hidden bg-[#E6DDD0]">
                  <SafeImage
                    src={cat.imageUrl}
                    alt={`${cat.name} collection`}
                    fallbackTitle={cat.name}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                  />
                </div>
                <div className="p-5 space-y-1.5">
                  <h3 className="font-serif text-2xl text-[#252321] group-hover:text-[#422638] transition-colors">
                    {cat.name}
                  </h3>
                  <p className="text-xs text-[#57514C] leading-relaxed line-clamp-2">
                    {cat.description}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Section 4: Brand Philosophy, Fragrance Storytelling & Gift Presentation */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
          <div className="lg:col-span-6">
            <div className="h-full min-h-[280px] border border-[#E6DDD0] bg-[#E6DDD0] overflow-hidden">
              <SafeImage
                src={ASSET_IMAGES.atelierPackaging}
                alt="AUREMIST warm-ivory linen presentation coffret with glass atomizer, raw sandalwood, and saffron threads"
                fallbackTitle="AUREMIST Presentation"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-xs tracking-[0.14em] uppercase text-[#7A6338]">House Philosophy</p>
            <h2 className="font-serif text-3xl sm:text-4xl text-[#252321]">
              Three-layer composition, transparent presentation
            </h2>
            <p className="text-sm sm:text-base text-[#57514C] leading-relaxed">
              Every AUREMIST listing discloses its full three-tier note pyramid—opening top notes,
              evolving heart accords, and enduring base woods or resins—alongside bottle size
              options and concentration so you can choose with clarity.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-4 border-t border-[#E6DDD0]">
              <div className="space-y-1">
                <p className="font-serif text-lg text-[#422638]">01. Top Notes</p>
                <p className="text-xs text-[#57514C] leading-relaxed">
                  First impression—citrus peels, saffron threads, and crisp botanicals.
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-serif text-lg text-[#422638]">02. Heart Notes</p>
                <p className="text-xs text-[#57514C] leading-relaxed">
                  The central character—Damask rose, neroli, jasmine, cedar, and agarwood.
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-serif text-lg text-[#422638]">03. Base Notes</p>
                <p className="text-xs text-[#57514C] leading-relaxed">
                  The dry-down—sandalwood, benzoin, vetiver, and dry amber resins.
                </p>
              </div>
            </div>

            <div className="pt-2 flex flex-wrap gap-6 text-sm">
              <Link
                to="/about"
                className="font-medium text-[#422638] border-b border-[#B39A68] pb-0.5 hover:text-[#252321]"
              >
                Read Our Story
              </Link>
              <Link
                to="/shipping-delivery"
                className="font-medium text-[#57514C] border-b border-transparent hover:border-[#D4C7B4] hover:text-[#252321] pb-0.5"
              >
                Pakistan Delivery & Payment Policy
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Section 5: New Arrivals Strip */}
      {newArrivals.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[#E6DDD0]">
            <div className="space-y-1.5">
              <p className="text-xs tracking-[0.14em] uppercase text-[#7A6338]">Recent Editions</p>
              <h2 className="font-serif text-3xl sm:text-4xl text-[#252321]">New Arrivals</h2>
            </div>
            <Link
              to="/shop?sort=newest"
              className="text-sm font-medium text-[#422638] hover:text-[#252321] border-b border-[#B39A68] pb-0.5 self-start sm:self-auto whitespace-nowrap"
            >
              Browse Newest
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-7 pt-8">
            {newArrivals.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
