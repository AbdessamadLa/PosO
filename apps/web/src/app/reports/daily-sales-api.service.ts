import { inject, Injectable } from '@angular/core';
import { AuthClientService } from 'auth-client';

export interface DailyPaymentGroup {
  method: string;
  count: number;
  totalCents: number;
}

export interface DailySalesReport {
  businessId: string;
  date: string;
  timezone: string;
  currencyCode: string;
  saleCount: number;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  discountCents: number;
  payments: DailyPaymentGroup[];
}

@Injectable({ providedIn: 'root' })
export class DailySalesApiService {
  private readonly auth = inject(AuthClientService);
  private readonly apiBaseUrl = '/api';

  async getDailySales(date: string): Promise<DailySalesReport> {
    const params = new URLSearchParams({ date });
    const response = await this.auth.apiFetch(
      this.apiBaseUrl,
      `/reports/daily-sales?${params.toString()}`,
    );
    if (!response.ok) {
      throw await this.errorFrom(response);
    }
    return (await response.json()) as DailySalesReport;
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
