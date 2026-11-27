import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.tsx';
import { useStore } from '../../context/StoreContext.tsx';
import { ASSET_IMAGES } from '../../data/seedData.ts';
import { formatPkr } from '../../lib/commerceLogic.ts';
import { saveProductAndInventory } from '../../services/firestoreService.ts';
import type { Audience, Product, ProductVariant } from '../../types/commerce.ts';

export function AdminProductsListPage() {
  const { products, inventoryMap, refreshStorefront, pushToast } = useStore();
  const { user } = useAuth();
  const [busyId, setBusyId] = useState<string | null>(null);

  const toggleActive = async (product: Product) => {
    if (!user) return;
    setBusyId(product.id);
    try {
      await saveProductAndInventory(
        { ...product, isActive: !product.isActive },
        false,
        { uid: user.uid, email: user.email || 'owner' },
      );
      await refreshStorefront();
      pushToast(
        `${product.name} ${product.isActive ? 'archived' : 'reactivated'}. Historical orders remain preserved.`,
        'success',
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#E6DDD0]">
        <div>
          <h1 className="font-serif text-3xl text-[#252321]">Products Catalogue</h1>
          <p className="text-xs text-[#57514C] mt-1">
            Create, edit, or archive fragrances. Archiving preserves historical order snapshots.
          </p>
        </div>
        <Link
          to="/admin/products/new"
          className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#422638] text-[#FFFCF7] text-xs font-medium hover:bg-[#331C2B] whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Product</span>
        </Link>
      </div>

      <div className="bg-[#FFFCF7] border border-[#E6DDD0] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F7F3EB] border-b border-[#E6DDD0] text-[#57514C]">
            <tr>
              <th className="px-4 py-3 font-medium">Product</th>
              <th className="px-4 py-3 font-medium">Family / Audience</th>
              <th className="px-4 py-3 font-medium">Variants & Pricing</th>
              <th className="px-4 py-3 font-medium">Total Stock</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6DDD0]">
            {products.map((prod) => {
              const stockSum = prod.variants.reduce(
                (s, v) => s + (inventoryMap[v.id]?.stock ?? v.stock ?? 0),
                0,
              );
              return (
                <tr key={prod.id} className="hover:bg-[#F7F3EB]">
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#252321]">{prod.name}</div>
                    <div className="font-mono text-[11px] text-[#57514C]">/products/{prod.slug}</div>
                  </td>
                  <td className="px-4 py-3">
                    {prod.fragranceFamily} · {prod.audience}
                  </td>
                  <td className="px-4 py-3 space-y-0.5 tabular-nums">
                    {prod.variants.map((v) => (
                      <div key={v.id}>
                        {v.sizeLabel}: {formatPkr(v.salePricePkr || v.pricePkr)}{' '}
                        <span className="font-mono text-[#57514C]">({v.sku})</span>
                      </div>
                    ))}
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold tabular-nums">{stockSum}</td>
                  <td className="px-4 py-3">
                    {prod.isActive ? 'Active' : 'Archived'}
                    {prod.isFeatured && ' · Featured'}
                  </td>
                  <td className="px-4 py-3 text-right space-x-3 whitespace-nowrap">
                    <Link
                      to={`/admin/products/${prod.id}/edit`}
                      className="text-[#422638] underline font-medium"
                    >
                      Edit
                    </Link>
                    <button
                      type="button"
                      disabled={busyId === prod.id}
                      onClick={() => void toggleActive(prod)}
                      className="text-[#57514C] underline hover:text-[#252321]"
                    >
                      {prod.isActive ? 'Archive' : 'Restore'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminProductFormPage() {
  const { id } = useParams();
  const isNew = !id;
  const { products, categories, refreshStorefront, pushToast } = useStore();
  const { user } = useAuth();
  const navigate = useNavigate();

  const existing = id ? products.find((p) => p.id === id) : undefined;

  const [name, setName] = useState(existing?.name || '');
  const [slug, setSlug] = useState(existing?.slug || '');
  const [subtitle, setSubtitle] = useState(existing?.subtitle || '');
  const [description, setDescription] = useState(existing?.description || '');
  const [fragranceFamily, setFragranceFamily] = useState(existing?.fragranceFamily || 'Oud');
  const [concentration, setConcentration] = useState(existing?.concentration || 'Eau de Parfum');
  const [audience, setAudience] = useState<Audience>(existing?.audience || 'Unisex');
  const [categorySlugs, setCategorySlugs] = useState<string[]>(existing?.categorySlugs || ['unisex']);
  const [topNotes, setTopNotes] = useState((existing?.topNotes || ['Bergamot', 'Saffron']).join(', '));
  const [heartNotes, setHeartNotes] = useState((existing?.heartNotes || ['Rose', 'Oud']).join(', '));
  const [baseNotes, setBaseNotes] = useState((existing?.baseNotes || ['Amber', 'Sandalwood']).join(', '));
  const [longevity, setLongevity] = useState(existing?.longevity || 'Balanced evening wear');
  const [projection, setProjection] = useState(existing?.projection || 'Moderate sillage');
  const [recommendedSeason, setRecommendedSeason] = useState(
    existing?.recommendedSeason || 'All Seasons',
  );
  const [recommendedOccasion, setRecommendedOccasion] = useState(
    existing?.recommendedOccasion || 'Formal & Everyday',
  );
  const [usageGuidance, setUsageGuidance] = useState(
    existing?.usageGuidance || 'Apply 2–3 sprays to pulse points. Store away from direct heat.',
  );
  const [imageUrl, setImageUrl] = useState(existing?.images[0] || ASSET_IMAGES.oudVelvet);
  const [isFeatured, setIsFeatured] = useState(existing?.isFeatured ?? false);
  const [isNewArrival, setIsNewArrival] = useState(existing?.isNewArrival ?? true);
  const [isBestSeller, setIsBestSeller] = useState(existing?.isBestSeller ?? false);
  const [isActive, setIsActive] = useState(existing?.isActive ?? true);
  const [variants, setVariants] = useState<ProductVariant[]>(
    existing?.variants || [
      {
        id: `var-${Date.now()}-50`,
        sku: `AUR-${Math.floor(100 + Math.random() * 900)}-050`,
        sizeLabel: '50 ml',
        volumeMl: 50,
        pricePkr: 12000,
        salePricePkr: null,
        stock: 15,
        lowStockThreshold: 5,
      },
    ],
  );
  const [saving, setSaving] = useState(false);

  const toggleCategory = (catSlug: string) => {
    setCategorySlugs((prev) =>
      prev.includes(catSlug) ? prev.filter((c) => c !== catSlug) : [...prev, catSlug],
    );
  };

  const updateVariant = (idx: number, patch: Partial<ProductVariant>) => {
    setVariants((prev) => prev.map((v, i) => (i === idx ? { ...v, ...patch } : v)));
  };

  const addVariant = () => {
    setVariants((prev) => [
      ...prev,
      {
        id: `var-${Date.now()}-${prev.length + 1}`,
        sku: `AUR-${Math.floor(100 + Math.random() * 900)}-100`,
        sizeLabel: '100 ml',
        volumeMl: 100,
        pricePkr: 19500,
        salePricePkr: null,
        stock: 10,
        lowStockThreshold: 4,
      },
    ]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || variants.length === 0) return;

    const cleanSlug =
      (slug.trim() || name.trim())
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `perfume-${Date.now()}`;

    const productId = existing?.id || `prod-${cleanSlug}`;

    const record: Product = {
      id: productId,
      slug: cleanSlug,
      name: name.trim(),
      subtitle: subtitle.trim(),
      description: description.trim(),
      fragranceFamily: fragranceFamily.trim(),
      concentration: concentration.trim(),
      audience,
      categorySlugs: categorySlugs.length > 0 ? categorySlugs : ['unisex'],
      topNotes: topNotes.split(',').map((s) => s.trim()).filter(Boolean),
      heartNotes: heartNotes.split(',').map((s) => s.trim()).filter(Boolean),
      baseNotes: baseNotes.split(',').map((s) => s.trim()).filter(Boolean),
      longevity: longevity.trim(),
      projection: projection.trim(),
      recommendedSeason: recommendedSeason.trim(),
      recommendedOccasion: recommendedOccasion.trim(),
      usageGuidance: usageGuidance.trim(),
      images: [imageUrl.trim() || ASSET_IMAGES.oudVelvet],
      variants: variants.map((v) => ({
        ...v,
        pricePkr: Math.max(100, Math.round(Number(v.pricePkr) || 0)),
        salePricePkr:
          v.salePricePkr && Number(v.salePricePkr) > 0 ? Math.round(Number(v.salePricePkr)) : null,
        stock: Math.max(0, Math.round(Number(v.stock) || 0)),
        lowStockThreshold: Math.max(0, Math.round(Number(v.lowStockThreshold) || 5)),
      })),
      isFeatured,
      isNewArrival,
      isBestSeller,
      isActive,
      isDemo: existing?.isDemo ?? false,
      createdAt: existing?.createdAt,
    };

    setSaving(true);
    try {
      await saveProductAndInventory(record, isNew, {
        uid: user.uid,
        email: user.email || 'owner',
      });
      await refreshStorefront();
      pushToast(`Product "${record.name}" saved.`, 'success');
      navigate('/admin/products');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between pb-4 border-b border-[#E6DDD0]">
        <h1 className="font-serif text-3xl text-[#252321]">
          {isNew ? 'Create Perfume Product' : `Edit ${existing?.name || 'Product'}`}
        </h1>
        <Link to="/admin/products" className="text-xs text-[#422638] underline">
          Cancel
        </Link>
      </div>

      <div className="bg-[#FFFCF7] border border-[#E6DDD0] p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
        <div>
          <label className="block text-[#57514C] mb-1">Product Name *</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
          />
        </div>
        <div>
          <label className="block text-[#57514C] mb-1">URL Slug</label>
          <input
            type="text"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="auto-generated-from-name"
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2 font-mono"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[#57514C] mb-1">Short Subtitle *</label>
          <input
            type="text"
            required
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[#57514C] mb-1">Description *</label>
          <textarea
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
          />
        </div>
        <div>
          <label className="block text-[#57514C] mb-1">Fragrance Family</label>
          <input
            type="text"
            required
            value={fragranceFamily}
            onChange={(e) => setFragranceFamily(e.target.value)}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
          />
        </div>
        <div>
          <label className="block text-[#57514C] mb-1">Concentration</label>
          <input
            type="text"
            required
            value={concentration}
            onChange={(e) => setConcentration(e.target.value)}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
          />
        </div>
        <div>
          <label className="block text-[#57514C] mb-1">Audience</label>
          <select
            value={audience}
            onChange={(e) => setAudience(e.target.value as Audience)}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
          >
            <option value="Unisex">Unisex</option>
            <option value="Men">Men</option>
            <option value="Women">Women</option>
          </select>
        </div>
        <div>
          <label className="block text-[#57514C] mb-1">Studio Photograph</label>
          <select
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
          >
            <option value={ASSET_IMAGES.oudVelvet}>Smoked Plum Flacon (Oud)</option>
            <option value={ASSET_IMAGES.neroliIvory}>Crystal Champagne Flacon (Fresh)</option>
            <option value={ASSET_IMAGES.cedarAmber}>Honey Amber Flacon (Woody)</option>
            <option value={ASSET_IMAGES.roseSaffron}>Faceted Rose Flacon (Floral)</option>
            <option value={ASSET_IMAGES.heroCampaign}>Travertine Signature Flacon</option>
            <option value={ASSET_IMAGES.atelierPackaging}>Atelier Gift Coffret</option>
          </select>
        </div>

        <div>
          <label className="block text-[#57514C] mb-1">Top Notes (comma-separated)</label>
          <input
            type="text"
            value={topNotes}
            onChange={(e) => setTopNotes(e.target.value)}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
          />
        </div>
        <div>
          <label className="block text-[#57514C] mb-1">Heart Notes (comma-separated)</label>
          <input
            type="text"
            value={heartNotes}
            onChange={(e) => setHeartNotes(e.target.value)}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
          />
        </div>
        <div>
          <label className="block text-[#57514C] mb-1">Base Notes (comma-separated)</label>
          <input
            type="text"
            value={baseNotes}
            onChange={(e) => setBaseNotes(e.target.value)}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
          />
        </div>
        <div>
          <label className="block text-[#57514C] mb-1">Season & Occasion</label>
          <input
            type="text"
            value={recommendedSeason}
            onChange={(e) => setRecommendedSeason(e.target.value)}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
          />
        </div>
        <div>
          <label className="block text-[#57514C] mb-1">Occasion</label>
          <input
            type="text"
            value={recommendedOccasion}
            onChange={(e) => setRecommendedOccasion(e.target.value)}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
          />
        </div>
        <div>
          <label className="block text-[#57514C] mb-1">Longevity / Projection</label>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={longevity}
              onChange={(e) => setLongevity(e.target.value)}
              className="bg-[#F7F3EB] border border-[#D4C7B4] px-2 py-2"
            />
            <input
              type="text"
              value={projection}
              onChange={(e) => setProjection(e.target.value)}
              className="bg-[#F7F3EB] border border-[#D4C7B4] px-2 py-2"
            />
          </div>
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[#57514C] mb-1">Usage & Storage Guidance</label>
          <input
            type="text"
            value={usageGuidance}
            onChange={(e) => setUsageGuidance(e.target.value)}
            className="w-full bg-[#F7F3EB] border border-[#D4C7B4] px-3 py-2"
          />
        </div>

        <div className="sm:col-span-2 space-y-2">
          <span className="block text-[#57514C]">Collections</span>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => toggleCategory(c.slug)}
                className={`px-3 py-1.5 border ${
                  categorySlugs.includes(c.slug)
                    ? 'bg-[#422638] text-[#FFFCF7] border-[#422638]'
                    : 'bg-[#F7F3EB] text-[#252321] border-[#D4C7B4]'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>

        <div className="sm:col-span-2 flex flex-wrap gap-5 pt-2">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            <span>Active on storefront</span>
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} />
            <span>Featured</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={isNewArrival}
              onChange={(e) => setIsNewArrival(e.target.checked)}
            />
            <span>New Arrival</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={isBestSeller}
              onChange={(e) => setIsBestSeller(e.target.checked)}
            />
            <span>Best Seller</span>
          </label>
        </div>
      </div>

      {/* Variants Section */}
      <div className="bg-[#FFFCF7] border border-[#E6DDD0] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-2xl text-[#252321]">Bottle Sizes & Variant Inventory</h2>
          <button
            type="button"
            onClick={addVariant}
            className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#422638] text-[#422638] text-xs font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Size</span>
          </button>
        </div>

        <div className="space-y-3">
          {variants.map((v, idx) => (
            <div
              key={v.id}
              className="grid grid-cols-2 sm:grid-cols-6 gap-3 p-3 bg-[#F7F3EB] border border-[#E6DDD0] text-xs items-end"
            >
              <div>
                <label className="block text-[#57514C] mb-1">Size Label</label>
                <input
                  type="text"
                  required
                  value={v.sizeLabel}
                  onChange={(e) => updateVariant(idx, { sizeLabel: e.target.value })}
                  className="w-full bg-[#FFFCF7] border border-[#D4C7B4] px-2 py-1.5"
                />
              </div>
              <div>
                <label className="block text-[#57514C] mb-1">SKU</label>
                <input
                  type="text"
                  required
                  value={v.sku}
                  onChange={(e) => updateVariant(idx, { sku: e.target.value })}
                  className="w-full bg-[#FFFCF7] border border-[#D4C7B4] px-2 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block text-[#57514C] mb-1">Price (PKR)</label>
                <input
                  type="number"
                  min={100}
                  required
                  value={v.pricePkr}
                  onChange={(e) => updateVariant(idx, { pricePkr: Number(e.target.value) })}
                  className="w-full bg-[#FFFCF7] border border-[#D4C7B4] px-2 py-1.5 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[#57514C] mb-1">Sale (PKR)</label>
                <input
                  type="number"
                  min={0}
                  value={v.salePricePkr ?? ''}
                  onChange={(e) =>
                    updateVariant(idx, {
                      salePricePkr: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  placeholder="Optional"
                  className="w-full bg-[#FFFCF7] border border-[#D4C7B4] px-2 py-1.5 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[#57514C] mb-1">Stock</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={v.stock}
                  onChange={(e) => updateVariant(idx, { stock: Number(e.target.value) })}
                  className="w-full bg-[#FFFCF7] border border-[#D4C7B4] px-2 py-1.5 tabular-nums"
                />
              </div>
              <div className="flex justify-end">
                {variants.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove variant"
                    className="p-2 text-[#991B1B]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="px-7 py-3 bg-[#422638] text-[#FFFCF7] text-xs font-medium tracking-wide hover:bg-[#331C2B]"
      >
        {saving ? 'Saving Product...' : 'Save Product & Inventory'}
      </button>
    </form>
  );
}
