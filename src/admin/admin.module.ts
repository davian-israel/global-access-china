import { Body, Controller, Get, Inject, Module, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { AdminGuard } from './admin.guard';
import { OrdersModule } from '../orders/orders.module';
import { OrdersService, STATUS_LABELS } from '../orders/orders.service';
import { CatalogModule } from '../catalog/catalog.module';
import { PRODUCT_SOURCE, ProductSource } from '../catalog/product-source.interface';
import { DbService } from '../db/db.service';
import { ConfigService } from '@nestjs/config';

@Controller('admin')
@UseGuards(AdminGuard)
class AdminController {
  constructor(
    private readonly orders: OrdersService,
    @Inject(PRODUCT_SOURCE) private readonly source: ProductSource & { raw?: (p: string, q: Record<string, string>) => Promise<any> },
    private readonly db: DbService,
    private readonly config: ConfigService,
  ) {}

  /** Taobao API calls per day and an estimated cost (Onebound bills CNY 0.022-0.05 per call). */
  @Get('usage')
  async usage() {
    const rows = await this.db.query(
      `select day::text as day, method, calls, failed from api_usage where day > current_date - 30 order by day desc, method`,
    );
    const cnyPerCall = Number(this.config.get('TAOBAO_CNY_PER_CALL', 0.05));
    const cnyPerUsd = Number(this.config.get('CNY_PER_USD', 7.1));
    const today = rows.filter((r) => r.day === new Date().toISOString().slice(0, 10)).reduce((s, r) => s + r.calls, 0);
    const month = rows.reduce((s, r) => s + r.calls, 0);
    return {
      liveSource: !!this.source.raw,
      dailyLimit: Number(this.config.get('TAOBAO_DAILY_CALL_LIMIT', 0)) || null,
      today,
      last30Days: month,
      estCostLast30DaysCny: Math.round(month * cnyPerCall * 100) / 100,
      estCostLast30DaysUsd: Math.round(((month * cnyPerCall) / cnyPerUsd) * 100) / 100,
      cnyPerCallAssumed: cnyPerCall,
      rows,
    };
  }

  @Get('statuses')
  statuses() {
    return STATUS_LABELS;
  }

  @Get('orders')
  list(@Query('status') status?: string) {
    return this.orders.list(status);
  }

  @Get('orders/:ref')
  get(@Param('ref') ref: string) {
    return this.orders.adminGet(ref);
  }

  @Patch('orders/:ref')
  update(@Param('ref') ref: string, @Body() body: { status?: string; note?: string; weighedKg?: number }) {
    return this.orders.adminUpdate(ref, body);
  }

  /** Shows the provider's raw response for one item, to check field mapping when a key is first added. */
  @Get('debug/raw-item/:id')
  async raw(@Param('id') id: string) {
    if (!this.source.raw) return { note: 'Sample catalogue in use; no provider connected.' };
    return this.source.raw('item_get', { num_iid: id, is_promotion: '1' });
  }
}

@Module({
  imports: [OrdersModule, CatalogModule],
  controllers: [AdminController],
  providers: [AdminGuard],
})
export class AdminModule {}
