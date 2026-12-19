import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { I18nService } from 'ui';
import { ReceiptApiService, type Receipt } from './receipt-api.service';

@Component({
  selector: 'app-receipt-view',
  templateUrl: './receipt-view.html',
  styleUrl: './receipt-view.scss',
})
export class ReceiptView implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ReceiptApiService);

  protected readonly receipt = signal<Receipt | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    const saleId = this.route.snapshot.paramMap.get('saleId');
    if (!saleId) {
      this.error.set('MISSING_SALE_ID');
      this.loading.set(false);
      return;
    }
    void this.load(saleId);
  }

  protected print(): void {
    window.print();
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

  protected method(method: string): string {
    if (method === 'cash') return this.i18n.t('sales.payment.cash');
    if (method === 'card') return this.i18n.t('sales.payment.card');
    return method;
  }

  private async load(saleId: string): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.receipt.set(await this.api.getBySale(saleId));
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'HTTP_ERROR');
    } finally {
      this.loading.set(false);
    }
  }
}
