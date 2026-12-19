import { Component, inject, OnInit, signal } from '@angular/core';
import { I18nService } from 'ui';
import {
  SalesApiService,
  type Sale,
  type SalePaymentMethod,
} from './sales-api.service';

@Component({
  selector: 'app-sales-history',
  templateUrl: './sales-history.html',
  styleUrl: './sales-history.scss',
})
export class SalesHistory implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly api = inject(SalesApiService);

  protected readonly sales = signal<Sale[]>([]);
  protected readonly total = signal(0);
  protected readonly page = signal(0);
  protected readonly pageSize = 20;
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly detailLoading = signal(false);
  protected readonly detailError = signal<string | null>(null);
  protected readonly selected = signal<Sale | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  protected changePage(delta: number): void {
    const next = this.page() + delta;
    if (next < 0 || (delta > 0 && next * this.pageSize >= this.total())) return;
    this.page.set(next);
    void this.load();
  }

  protected async openSale(sale: Sale): Promise<void> {
    this.detailLoading.set(true);
    this.detailError.set(null);
    this.selected.set(null);
    try {
      this.selected.set(await this.api.getSale(sale.id));
    } catch (error) {
      this.detailError.set(this.message(error));
    } finally {
      this.detailLoading.set(false);
    }
  }

  protected closeDetail(): void {
    this.selected.set(null);
    this.detailError.set(null);
  }

  protected itemCount(sale: Sale): number {
    return sale.lines.reduce((sum, line) => sum + line.quantity, 0);
  }

  protected paymentMethod(method: SalePaymentMethod): string {
    return method === 'cash'
      ? this.i18n.t('sales.payment.cash')
      : this.i18n.t('sales.payment.card');
  }

  protected money(cents: number, currency = 'MAD'): string {
    return `${(cents / 100).toFixed(2)} ${currency}`;
  }

  protected date(value: string): string {
    const locale = this.i18n.locale() === 'ar' ? 'ar-MA' : 'fr-MA';
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value));
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const page = await this.api.listSales({
        skip: this.page() * this.pageSize,
        take: this.pageSize,
      });
      this.sales.set(page.items);
      this.total.set(page.total);
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.loading.set(false);
    }
  }

  private message(error: unknown): string {
    return error instanceof Error ? error.message : 'HTTP_ERROR';
  }
}
