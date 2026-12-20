import { Component, inject, OnInit, signal } from '@angular/core';
import { I18nService } from 'ui';
import {
  DailySalesApiService,
  type DailyPaymentGroup,
  type DailySalesReport,
} from './daily-sales-api.service';

function localDate(): string {
  const now = new Date();
  const shifted = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return shifted.toISOString().slice(0, 10);
}

@Component({
  selector: 'app-daily-sales',
  templateUrl: './daily-sales.html',
  styleUrl: './daily-sales.scss',
})
export class DailySales implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly api = inject(DailySalesApiService);

  protected readonly date = signal(localDate());
  protected readonly report = signal<DailySalesReport | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  protected setDate(event: Event): void {
    this.date.set((event.target as HTMLInputElement).value);
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.report.set(await this.api.getDailySales(this.date()));
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'HTTP_ERROR');
    } finally {
      this.loading.set(false);
    }
  }

  protected paymentMethod(group: DailyPaymentGroup): string {
    if (group.method === 'cash') return this.i18n.t('sales.payment.cash');
    if (group.method === 'card') return this.i18n.t('sales.payment.card');
    return group.method;
  }

  protected money(cents: number, currency = 'MAD'): string {
    return `${(cents / 100).toFixed(2)} ${currency}`;
  }
}
