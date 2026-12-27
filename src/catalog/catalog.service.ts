import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DbService } from '../db/db.service';
import { PRODUCT_SOURCE, ProductSource, SearchSort, SourceItem } from './product-source.interface';
import { category, narrower, scopedQuery, HOME_ROWS } from './taxonomy';

export interface ListFilters {
  sort?: string;
  minUsd?: number;
  maxUsd?: number;
}
import { TranslationService } from './translation.service';
import { PricingService } from './pricing.service';
import { SampleSource } from './sample.source';

// Brand words we never list (counterfeit risk, customs seizures).
const BLOCKED = [
  'nike', 'adidas', 'gucci', 'louis vuitton', 'chanel', 'prada', 'dior', 'balenciaga', 'rolex',
  'apple', 'iphone', 'airpods', 'samsung', 'supreme', 'yeezy', 'jordan', 'versace', 'hermes',
  '耐克', '阿迪', '古驰', '香奈儿', '路易威登', '苹果', '劳力士', '巴黎世家', '迪奥', '普拉达',
];

export interface ProductView {
  id: string;
  title: string;
  titleZh: string;
  description: string | null;
  category: string | null;
  priceUsd: number;
  images: string[];
  skus: { skuId: string; options: Record<string, string>; priceUsd: number; inStock: boolean }[];
  weightKg: number;
  weightEstimated: boolean;
  airHintUsd: number;
  sellerId: string | null;
  sourceUrl: string | null;
  sample: boolean;
}

@Injectable()
export class CatalogService {
  private readonly log = new Logger(CatalogService.name);
  private readonly cacheHours: number;
  private readonly defaultKg: number;
  private readonly searchCacheHours: number;

  constructor(
    @Inject(PRODUCT_SOURCE) private readonly source: ProductSource & { isSample?: boolean },
    private readonly tr: TranslationService,
    private readonly pricing: PricingService,
    private readonly db: DbService,
    config: ConfigService,
  ) {
    this.cacheHours = Number(config.get('PRODUCT_CACHE_HOURS', 6));
    this.defaultKg = Number(config.get('DEFAULT_WEIGHT_KG', 0.5));
    this.searchCacheHours = Number(config.get('SEARCH_CACHE_HOURS', 12));
  }

  get isSample() {
    return !!this.source.isSample;
  }

  /** USD price filter -> the CNY Taobao price before our markup. */
  private toCny(usd?: number) {
    return usd && usd > 0 ? (usd * this.pricing.cnyPerUsd) / this.pricing.markup : undefined;
  }

  /** Search Taobao, optionally inside one department or subcategory of the ontology (`withinId`).
   *  Still one (cached) Taobao call: the concept's Chinese label narrows the query. */
  async search(queryEn: string, page = 1, f: ListFilters = {}, withinId?: string) {
    const q = (queryEn ?? '').slice(0, 120);
    if (!q.trim()) throw new BadRequestException('Type something to search for.');
    const within = withinId ? category(withinId) : undefined;
    const translated = this.isSample ? q : await this.tr.toChinese(q);
    const queryZh = within && !this.isSample ? scopedQuery(within, translated) : translated;
    const res = await this.list(queryZh, page, f, { withinCategoryId: within?.id });
    const parent = within?.broader ? category(within.broader) : null;
    return {
      ...res,
      query: q,
      queryZh,
      within: within
        ? {
            id: within.id,
            en: within.en,
            parent: parent ? { id: parent.id, en: parent.en } : null,
            subcategories: narrower(within.broader ?? within.id).map((x) => ({ id: x.id, en: x.en })),
          }
        : null,
    };
  }

  /** Browse a category from the ontology: its Chinese query goes straight to Taobao, no translation needed. */
  async browse(categoryId: string, page = 1, f: ListFilters = {}) {
    const c = category(categoryId);
    if (!c) throw new NotFoundException('Category not found.');
    const res = await this.list(c.query, page, { sort: 'best', ...f }, { categoryId: c.id });
    const parent = c.broader ? category(c.broader) : null;
    return {
      ...res,
      category: { id: c.id, en: c.en, zh: c.zh, parent: parent ? { id: parent.id, en: parent.en, ...this.stocked(parent.id) } : null },
      subcategories: narrower(c.broader ?? c.id).map((x) => ({ id: x.id, en: x.en, ...this.stocked(x.id) })),
    };
  }

  /** Preview mode only: whether the sample catalogue has anything in this concept, so an empty
   *  department page can point to one that isn't. Live mode adds nothing (no counts, no calls). */
  private stocked(id: string): { hasProducts?: boolean } {
    return this.isSample ? { hasProducts: (this.source as unknown as SampleSource).hasProducts(id) } : {};
  }

  /** The department tree for menus. In the preview each department and subcategory says whether
   *  the sample catalogue has anything in it, so featured links and home tiles can skip or mark
   *  empty ones. Live mode returns the tree unchanged (no counts, no Taobao calls). */
  departments<T extends { id: string; children: { id: string }[] }>(deps: T[]): T[] {
    if (!this.isSample) return deps;
    return deps.map((d) => ({ ...d, ...this.stocked(d.id), children: d.children.map((c) => ({ ...c, ...this.stocked(c.id) })) }));
  }

  /** Home page rows: a few products from each featured category (cached like any search). */
  async home() {
    const rows = [];
    for (const id of HOME_ROWS) {
      const c = category(id);
      if (!c) continue;
      try {
        const r = await this.browse(id, 1, {});
        if (r.items.length) rows.push({ category: { id: c.id, en: c.en }, items: r.items.slice(0, 10) });
      } catch (e) {
        this.log.warn(`home row ${id} failed: ${e}`);
      }
    }
    return rows;
  }

  private async list(queryZh: string, page: number, f: ListFilters, extra: { categoryId?: string; withinCategoryId?: string }) {
    const sort: SearchSort = (['relevance', 'best', 'price_asc', 'price_desc'] as const).includes(f.sort as any) ? (f.sort as SearchSort) : 'relevance';
    const opts = { sort, minCny: this.toCny(f.minUsd), maxCny: this.toCny(f.maxUsd), categoryId: extra.categoryId, withinCategoryId: extra.withinCategoryId };
    // Live searches are cached: every Taobao call is billed, and popular searches repeat.
    const cacheKey = [queryZh.toLowerCase().trim(), page, sort, Math.round(opts.minCny ?? 0), Math.round(opts.maxCny ?? 0)].join('|');
    if (!this.isSample) {
      const hit = await this.db.one<{ data: any }>(
        `select data from search_cache where k = $1 and fetched_at > now() - ($2 || ' hours')::interval`,
        [cacheKey, String(this.searchCacheHours)],
      );
      if (hit) return hit.data;
    }
    const res = await this.source.search(queryZh, page, opts);
    const items = [];
    for (const it of res.items) {
      const title = this.isSample
        ? (this.source as unknown as SampleSource).english(it.sourceId)?.title ?? it.titleZh
        : await this.tr.toEnglish(it.titleZh);
      if (this.blocked(title, it.titleZh)) continue;
      items.push({ id: it.sourceId, title, priceUsd: this.pricing.itemPriceUsd(it.priceCny), image: it.images[0] ?? null, sales: it.sales ?? null });
    }
    const out = { page, total: res.total ?? items.length, hasMore: !!res.hasMore, sort, items, sample: this.isSample };
    if (!this.isSample) {
      await this.db.query(
        `insert into search_cache(k, data, fetched_at) values ($1, $2, now())
         on conflict (k) do update set data = excluded.data, fetched_at = now()`,
        [cacheKey, JSON.stringify(out)],
      );
    }
    return out;
  }

  async featured() {
    if (this.isSample) {
      const res = await this.source.search('', 1);
      return Promise.all(res.items.slice(0, 16).map((i) => this.getProduct(i.sourceId)));
    }
    // Live mode: show the most recently viewed real products.
    const rows = await this.db.query<{ id: string }>('select id from products order by fetched_at desc limit 12');
    const out = [];
    for (const r of rows) {
      try {
        out.push(await this.getProduct(r.id));
      } catch {
        /* skip items that disappeared */
      }
    }
    return out;
  }

  async getProduct(id: string, fresh = false): Promise<ProductView> {
    if (!/^[\w-]{1,40}$/.test(id)) throw new BadRequestException('Invalid product id.');
    if (!fresh) {
      const hit = await this.db.one<{ data: ProductView }>(
        `select data from products where id = $1 and fetched_at > now() - ($2 || ' hours')::interval`,
        [id, String(this.cacheHours)],
      );
      if (hit) return hit.data;
    }
    return (await this.fetchFresh(id)).view;
  }

  /** One provider call: fetch, translate, check, cache. Returns the raw item too, for checkout. */
  private async fetchFresh(id: string): Promise<{ view: ProductView; it: SourceItem }> {
    let it: SourceItem;
    try {
      it = await this.source.getItem(id);
    } catch (e) {
      if (String(e).includes('not-found')) throw new NotFoundException('This product is no longer available.');
      throw e;
    }
    const view = await this.toView(it);
    if (this.blocked(view.title, view.titleZh)) throw new BadRequestException('This product cannot be listed.');
    await this.db.query(
      `insert into products(id, source, data, fetched_at) values ($1, $2, $3, now())
       on conflict (id) do update set data = excluded.data, fetched_at = now()`,
      [view.id, it.source, JSON.stringify(view)],
    );
    return { view, it };
  }

  async fromLink(link: string) {
    const id = this.extractId(link);
    if (!id) throw new BadRequestException('Paste a full Taobao or Tmall product link, e.g. https://item.taobao.com/item.htm?id=123456');
    return this.getProduct(id);
  }

  private async toView(it: SourceItem): Promise<ProductView> {
    const sample = this.isSample ? (this.source as unknown as SampleSource).english(it.sourceId) : null;
    const title = sample?.title ?? (await this.tr.toEnglish(it.titleZh));
    const skus = [];
    for (const s of it.skus) {
      skus.push({
        skuId: s.skuId,
        options: sample?.options?.[s.skuId] ?? (await this.tr.options(s.props)),
        priceUsd: this.pricing.itemPriceUsd(s.priceCny),
        inStock: s.stock === undefined ? true : s.stock > 0,
      });
    }
    const kg = it.weightKg && it.weightKg > 0 ? it.weightKg : this.defaultKg;
    return {
      id: it.sourceId,
      title,
      titleZh: it.titleZh,
      description: it.descriptionZh ? await this.tr.toEnglish(it.descriptionZh) : null,
      category: this.isSample ? (this.source as unknown as SampleSource).categoryOf(it.sourceId) : null,
      priceUsd: this.pricing.itemPriceUsd(it.priceCny),
      images: it.images,
      skus,
      weightKg: kg,
      weightEstimated: !(it.weightKg && it.weightKg > 0),
      airHintUsd: this.pricing.airHintUsd(kg),
      sellerId: it.sellerId ?? null,
      sourceUrl: it.url || null,
      sample: this.isSample,
    };
  }

  /** CNY price for a product/SKU, read fresh from the source at checkout so customers pay today's price. */
  async checkoutLine(productId: string, skuId: string | null) {
    if (!/^[\w-]{1,40}$/.test(productId)) throw new BadRequestException('Invalid product id.');
    const { view: p, it: raw } = await this.fetchFresh(productId);
    let priceCny = raw.priceCny;
    let options: Record<string, string> = {};
    if (raw.skus.length) {
      const s = raw.skus.find((x) => x.skuId === skuId);
      if (!s) throw new BadRequestException(`Choose an option for "${p.title}".`);
      if (s.stock !== undefined && s.stock <= 0) throw new BadRequestException(`"${p.title}" is out of stock in that option.`);
      priceCny = s.priceCny;
      options = p.skus.find((x) => x.skuId === skuId)?.options ?? {};
    }
    return { product: p, priceCny, options };
  }

  private extractId(link: string): string | null {
    try {
      const u = new URL(String(link).trim());
      if (!/(^|\.)taobao\.com$|(^|\.)tmall\.com$/.test(u.hostname)) return null;
      const id = u.searchParams.get('id');
      return id && /^\d{5,20}$/.test(id) ? id : null;
    } catch {
      return null;
    }
  }

  private blocked(...texts: string[]) {
    const t = texts.join(' ').toLowerCase();
    return BLOCKED.some((w) => (/^[a-z ]+$/.test(w) ? new RegExp(`(^|[^a-z])${w}([^a-z]|$)`).test(t) : t.includes(w)));
  }
}
