import { BadRequestException, Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CatalogService } from './catalog.service';
import { PricingService, ShipMethod } from './pricing.service';
import { tree, EXCLUDED } from './taxonomy';

function filters(sort?: string, min?: string, max?: string) {
  const n = (v?: string) => (v && Number(v) > 0 ? Math.min(Number(v), 100000) : undefined);
  return { sort, minUsd: n(min), maxUsd: n(max) };
}
const pageNo = (p?: string) => Math.max(1, Math.min(50, Number(p) || 1));

@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService, private readonly pricing: PricingService) {}

  @Get('search')
  search(@Query('q') q: string, @Query('page') page?: string, @Query('sort') sort?: string, @Query('min') min?: string, @Query('max') max?: string, @Query('c') c?: string) {
    return this.catalog.search(q, pageNo(page), filters(sort, min, max), c ? String(c).slice(0, 60) : undefined);
  }

  @Get('categories')
  categories() {
    return { departments: this.catalog.departments(tree()), excluded: EXCLUDED };
  }

  @Get('browse/:id')
  browse(@Param('id') id: string, @Query('page') page?: string, @Query('sort') sort?: string, @Query('min') min?: string, @Query('max') max?: string) {
    return this.catalog.browse(id, pageNo(page), filters(sort, min, max));
  }

  @Get('home')
  home() {
    return this.catalog.home();
  }

  @Get('featured')
  featured() {
    return this.catalog.featured();
  }

  @Get('products/:id')
  product(@Param('id') id: string) {
    return this.catalog.getProduct(id);
  }

  @Post('from-link')
  fromLink(@Body('url') url: string) {
    return this.catalog.fromLink(url);
  }

  /** Estimate for the cart page. The order endpoint recalculates everything server-side. */
  @Post('quote')
  async quote(@Body() body: { method: ShipMethod; items: { productId: string; skuId?: string; qty: number }[] }) {
    if (!Array.isArray(body?.items) || !body.items.length || body.items.length > 50) {
      throw new BadRequestException('Your cart is empty.');
    }
    const method: ShipMethod = body.method === 'air' ? 'air' : 'sea';
    const lines = [];
    const sellers = new Set<string>();
    for (const i of body.items) {
      const p = await this.catalog.getProduct(String(i.productId));
      const sku = p.skus.find((s) => s.skuId === i.skuId);
      const usd = sku ? sku.priceUsd : p.priceUsd;
      lines.push({ priceCny: (usd * this.pricing.cnyPerUsd) / this.pricing.markup, qty: Math.max(1, Math.min(99, Number(i.qty) || 1)), weightKg: p.weightKg });
      sellers.add(p.sellerId ?? p.id);
    }
    return this.pricing.quote(lines, method, sellers.size);
  }
}
