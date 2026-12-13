import { Injectable, Logger } from '@nestjs/common';
import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DbService } from '../db/db.service';
import { ProductSource, SearchOptions, SourceItem, SourceSearchResult } from './product-source.interface';

/**
 * Onebound-style Taobao data gateway: https://api-gw.onebound.cn/taobao/<api_name>/?key=&secret=
 * Methods used: item_search, item_get, item_list_weight.
 *
 * Billing (Onebound, Dec 2026): pay per call, CNY 0.022 / 0.023 / 0.05 depending on the
 * endpoint; trial is 3 days at about 100 calls a day. Every call is counted in api_usage,
 * and TAOBAO_DAILY_CALL_LIMIT stops calls before the trial (or your budget) runs out.
 * Errors 4000/4001/4002 are not charged by Onebound, so they are retried once.
 *
 * Field names follow Onebound's published response examples. When your key
 * arrives, call GET /api/admin/debug/raw-item/:id to see a real response and
 * adjust mapItem() if anything differs.
 */
@Injectable()
export class OneboundSource implements ProductSource {
  readonly isSample = false;
  private readonly log = new Logger(OneboundSource.name);
  private readonly base: string;
  private readonly key: string;
  private readonly secret: string;
  private readonly timeoutMs: number;
  private readonly lang: string;
  private readonly dailyLimit: number;

  constructor(config: ConfigService, private readonly db: DbService) {
    this.base = config.get('TAOBAO_API_BASE', 'https://api-gw.onebound.cn');
    this.key = config.getOrThrow('TAOBAO_API_KEY');
    this.secret = config.get('TAOBAO_API_SECRET', '');
    this.timeoutMs = Number(config.get('TAOBAO_API_TIMEOUT_MS', 15000));
    // Onebound says its lang=en is incomplete and lowers the success rate, so we translate
    // ourselves when a translation key is set, and only fall back to the provider's English.
    const ownTranslator = !!(config.get('DEEPL_API_KEY') || config.get('GOOGLE_TRANSLATE_API_KEY'));
    this.lang = config.get('TAOBAO_LANG') || (ownTranslator ? 'cn' : 'en');
    this.dailyLimit = Number(config.get('TAOBAO_DAILY_CALL_LIMIT', 0)) || 0;
  }

  /** Calls one Onebound method with the daily limit, usage counting and one retry on uncharged errors. */
  async raw(path: string, params: Record<string, string>) {
    if (this.dailyLimit > 0) {
      const row = await this.db.one<{ n: string }>('select coalesce(sum(calls),0) as n from api_usage where day = current_date');
      if (Number(row?.n ?? 0) >= this.dailyLimit) {
        throw new ServiceUnavailableException('Product search has reached today\'s limit. Please try again tomorrow.');
      }
    }
    try {
      const body = await this.once(path, params);
      await this.count(path, false);
      return body;
    } catch (e: any) {
      if (!e?.retryable) {
        await this.count(path, true);
        throw e;
      }
      this.log.warn(`${path} retrying after: ${e.message}`);
      await new Promise((r) => setTimeout(r, 600));
      try {
        const body = await this.once(path, params);
        await this.count(path, false);
        return body;
      } catch (e2) {
        await this.count(path, true);
        throw e2;
      }
    }
  }

  private async count(method: string, failed: boolean) {
    await this.db
      .query(
        `insert into api_usage(day, method, calls, failed) values (current_date, $1, 1, $2)
         on conflict (day, method) do update set calls = api_usage.calls + 1, failed = api_usage.failed + excluded.failed`,
        [method, failed ? 1 : 0],
      )
      .catch((e) => this.log.warn(`usage count failed: ${e}`));
  }

  private async once(path: string, params: Record<string, string>) {
    const qs = new URLSearchParams({ key: this.key, secret: this.secret, lang: this.lang, ...params });
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), this.timeoutMs);
    try {
      const res = await fetch(`${this.base}/taobao/${path}/?${qs}`, {
        signal: ctrl.signal,
        headers: { 'Accept-Encoding': 'gzip' },
      });
      if (!res.ok) throw Object.assign(new Error(`Taobao API ${path}: HTTP ${res.status}`), { retryable: res.status >= 500 });
      const body = await res.json();
      const code = String(body.error_code ?? '0000');
      if (code !== '0000' && code !== '2000') {
        // 4000 server error, 4001 network error, 4002 target server error: not charged, worth one retry.
        throw Object.assign(new Error(`Taobao API ${path}: ${body.reason || body.error || code}`), { retryable: ['4000', '4001', '4002'].includes(code) });
      }
      return body;
    } catch (e: any) {
      if (e?.name === 'AbortError') throw Object.assign(new Error(`Taobao API ${path}: timed out`), { retryable: true });
      throw e;
    } finally {
      clearTimeout(t);
    }
  }

  async search(queryZh: string, page = 1, opts: SearchOptions = {}): Promise<SourceSearchResult> {
    // Only documented item_search parameters are sent: Onebound charges for calls with bad parameters.
    const params: Record<string, string> = { q: queryZh, page: String(page) };
    const sort = { best: '_sale', price_asc: 'bid2', price_desc: '_bid2' }[opts.sort ?? ''];
    if (sort) params.sort = sort;
    if (opts.minCny && opts.minCny > 0) params.start_price = String(Math.floor(opts.minCny));
    if (opts.maxCny && opts.maxCny > 0) params.end_price = String(Math.ceil(opts.maxCny));
    const body = await this.raw('item_search', params);
    const list: any[] = body.items?.item ?? [];
    const total = Number(body.items?.real_total_results ?? body.items?.total_results ?? list.length);
    return {
      page,
      total,
      hasMore: body.items?.has_more !== undefined ? String(body.items.has_more) === 'true' : list.length > 0,
      items: list
        .filter((it) => it && it.num_iid)
        .map((it) => ({
          sourceId: String(it.num_iid),
          titleZh: it.title,
          priceCny: Number(it.promotion_price || it.price),
          images: [this.fixUrl(it.pic_url)].filter(Boolean),
          url: it.detail_url ?? `https://item.taobao.com/item.htm?id=${it.num_iid}`,
          sales: it.sales !== undefined && it.sales !== null && it.sales !== '' ? Number(String(it.sales).replace(/[^0-9.]/g, '')) || 0 : undefined,
        })),
    };
  }

  async getItem(sourceId: string): Promise<SourceItem> {
    const body = await this.raw('item_get', { num_iid: sourceId, is_promotion: '1' });
    if (!body.item) throw new Error('item-not-found');
    const item = this.mapItem(body.item);
    if (!item.weightKg) item.weightKg = await this.weight(sourceId);
    return item;
  }

  // Weights rarely change; remember them so repeat views and checkouts don't pay for another call.
  private readonly weights = new Map<string, number | undefined>();

  private async weight(sourceId: string): Promise<number | undefined> {
    if (this.weights.has(sourceId)) return this.weights.get(sourceId);
    if (this.weights.size > 20000) this.weights.clear();
    const w = await this.lookupWeight(sourceId);
    this.weights.set(sourceId, w);
    return w;
  }

  private async lookupWeight(sourceId: string): Promise<number | undefined> {
    try {
      const body = await this.raw('item_list_weight', { num_iids: sourceId });
      const row = (body.items?.item ?? body.items ?? [])[0];
      const w = Number(row?.weight);
      if (!Number.isFinite(w) || w <= 0) return undefined;
      return row?.unit === 'g' ? w / 1000 : w;
    } catch (e) {
      this.log.warn(`weight lookup failed for ${sourceId}: ${e}`);
      return undefined;
    }
  }

  private mapItem(it: any): SourceItem {
    const skus = (it.skus?.sku ?? []).map((s: any) => ({
      skuId: String(s.sku_id),
      props: this.parseProps(s.properties_name),
      priceCny: Number(s.promotion_price || s.price),
      stock: s.quantity !== undefined ? Number(s.quantity) : undefined,
    }));
    const prices = skus.map((s) => s.priceCny).filter((n) => n > 0);
    const weight = Number(it.item_weight || it.weight);
    return {
      sourceId: String(it.num_iid),
      source: 'taobao',
      titleZh: it.title,
      descriptionZh: it.desc_short || undefined,
      priceCny: prices.length ? Math.min(...prices) : Number(it.promotion_price || it.price),
      images: (it.item_imgs ?? []).map((i: any) => this.fixUrl(i.url)).filter(Boolean),
      skus,
      weightKg: Number.isFinite(weight) && weight > 0 ? weight : undefined,
      sellerName: it.nick ?? it.seller_info?.shop_name,
      sellerId: it.seller_id ? String(it.seller_id) : it.nick,
      url: it.detail_url ?? `https://item.taobao.com/item.htm?id=${it.num_iid}`,
    };
  }

  /** "1627207:28320:颜色分类:黑色;20509:28314:尺码:M" -> { 颜色分类: 黑色, 尺码: M } */
  private parseProps(raw?: string): Record<string, string> {
    const out: Record<string, string> = {};
    for (const part of (raw ?? '').split(';')) {
      const bits = part.split(':');
      if (bits.length >= 4) out[bits[2]] = bits.slice(3).join(':');
    }
    return out;
  }

  private fixUrl(u?: string) {
    if (!u) return '';
    return u.startsWith('//') ? `https:${u}` : u;
  }
}
