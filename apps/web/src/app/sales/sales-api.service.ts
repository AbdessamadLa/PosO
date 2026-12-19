import { inject, Injectable } from '@angular/core';
import { AuthClientService } from 'auth-client';

export type SalePaymentMethod = 'cash' | 'card';

export interface SaleLine {
  id: string;
  sku: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
  taxRateBps: number;
  lineSubtotalCents: number;
  lineTaxCents: number;
  lineTotalCents: number;
}

export interface SalePayment {
  id: string;
  method: SalePaymentMethod;
  amountCents: number;
  reference: string | null;
  createdBy: string;
  createdAt: string;
}

export interface Sale {
  id: string;
  businessId: string;
  branchId: string;
  orderId: string;
  saleNumber: string;
  status: 'completed' | 'refunded';
  currencyCode: string;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  discountCents: number;
  idempotencyKey: string;
  createdBy: string;
  createdAt: string;
  lines: SaleLine[];
  payments: SalePayment[];
}

export interface SalePage {
  items: Sale[];
  total: number;
  skip: number;
  take: number;
}

export interface ListSalesQuery {
  skip?: number;
  take?: number;
}

@Injectable({ providedIn: 'root' })
export class SalesApiService {
  private readonly auth = inject(AuthClientService);
  private readonly apiBaseUrl = '/api';

  async listSales(query: ListSalesQuery = {}): Promise<SalePage> {
    const params = new URLSearchParams();
    if (query.skip !== undefined) params.set('skip', String(query.skip));
    if (query.take !== undefined) params.set('take', String(query.take));
    const suffix = params.toString();
    return this.request<SalePage>(`/sales${suffix ? `?${suffix}` : ''}`);
  }

  async getSale(saleId: string): Promise<Sale> {
    return this.request<Sale>(`/sales/${encodeURIComponent(saleId)}`);
  }

  private async request<T>(path: string): Promise<T> {
    const response = await this.auth.apiFetch(this.apiBaseUrl, path);
    if (!response.ok) {
      throw await this.errorFrom(response);
    }
    return (await response.json()) as T;
  }

  private async errorFrom(response: Response): Promise<Error> {
    try {
      const body = (await response.json()) as {
        error?: { message?: string };
        message?: string | string[];
      };
      const message = body.error?.message
        ? body.error.message
        : Array.isArray(body.message)
          ? body.message[0]
          : body.message;
      return new Error(message || `HTTP_${response.status}`);
    } catch {
      return new Error(`HTTP_${response.status}`);
    }
  }
}
