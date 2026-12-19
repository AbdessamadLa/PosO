import { inject, Injectable } from '@angular/core';
import { AuthClientService } from 'auth-client';

export interface ReceiptPayload {
  business: {
    name: string;
    legalName: string | null;
    currencyCode: string;
  };
  branch: {
    name: string;
    addressLine1: string | null;
    city: string | null;
    postalCode: string | null;
    countryCode: string | null;
  };
  sale: {
    saleNumber: string;
    status: string;
    currencyCode: string;
    issuedAt: string;
  };
  lines: Array<{
    sku: string;
    name: string;
    quantity: number;
    unitPriceCents: number;
    taxRateBps: number;
    lineSubtotalCents: number;
    lineTaxCents: number;
    lineTotalCents: number;
  }>;
  payments: Array<{
    method: string;
    amountCents: number;
    reference: string | null;
    paidAt: string;
  }>;
  totals: {
    subtotalCents: number;
    taxCents: number;
    totalCents: number;
    discountCents: number;
  };
}

export interface Receipt {
  id: string;
  businessId: string;
  branchId: string;
  saleId: string;
  receiptNumber: string;
  status: string;
  currencyCode: string;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  discountCents: number;
  issuedAt: string;
  createdBy: string;
  createdAt: string;
  payload: ReceiptPayload;
}

@Injectable({ providedIn: 'root' })
export class ReceiptApiService {
  private readonly auth = inject(AuthClientService);
  private readonly apiBaseUrl = '/api';

  async getBySale(saleId: string): Promise<Receipt> {
    const response = await this.auth.apiFetch(
      this.apiBaseUrl,
      `/receipts/sales/${encodeURIComponent(saleId)}`,
    );
    if (!response.ok) {
      throw new Error(`HTTP_${response.status}`);
    }
    return (await response.json()) as Receipt;
  }
}
