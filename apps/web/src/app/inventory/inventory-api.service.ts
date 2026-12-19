import { inject, Injectable } from '@angular/core';
import { AuthClientService } from 'auth-client';

export type StockMovementType = 'receipt' | 'adjustment' | 'sale';

export interface StockLocation {
  id: string;
  businessId: string;
  branchId: string;
  code: string;
  name: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StockBalance {
  businessId: string;
  productId: string;
  locationId: string;
  quantityOnHand: number;
  updatedAt: string;
  product: { sku: string; name: string; unit: string };
  location: { code: string; name: string };
}

export interface StockMovement {
  id: string;
  branchId: string;
  locationId: string;
  productId: string;
  saleId: string | null;
  type: StockMovementType;
  quantityDelta: number;
  quantityAfter: number;
  reference: string | null;
  note: string | null;
  createdBy: string;
  createdAt: string;
  product: { sku: string; name: string };
  location: { code: string; name: string };
  sale: { saleNumber: string } | null;
}

@Injectable({ providedIn: 'root' })
export class InventoryApiService {
  private readonly auth = inject(AuthClientService);
  private readonly apiBaseUrl = '/api';

  listLocations(): Promise<StockLocation[]> {
    return this.request<StockLocation[]>('/inventory/locations');
  }

  createLocation(input: {
    code: string;
    name: string;
  }): Promise<StockLocation> {
    return this.request<StockLocation>('/inventory/locations', {
      method: 'POST',
      ...this.json(input),
    });
  }

  listBalances(): Promise<StockBalance[]> {
    return this.request<StockBalance[]>('/inventory/balances?take=200');
  }

  listMovements(): Promise<StockMovement[]> {
    return this.request<StockMovement[]>('/inventory/movements?take=200');
  }

  adjustStock(input: {
    productId: string;
    locationId: string;
    quantityDelta: number;
    reference?: string;
  }): Promise<StockMovement> {
    return this.request<StockMovement>('/inventory/adjustments', {
      method: 'POST',
      ...this.json(input),
    });
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await this.auth.apiFetch(this.apiBaseUrl, path, init);
    if (!response.ok) {
      throw await this.errorFrom(response);
    }
    return (await response.json()) as T;
  }

  private json(body: unknown): Pick<RequestInit, 'headers' | 'body'> {
    return {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    };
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
