import { inject, Injectable } from '@angular/core';
import { AuthClientService } from 'auth-client';

export interface Product {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  priceCents: number;
  taxRateBps: number;
  currencyCode: string;
  unit: string;
  isActive: boolean;
  trackInventory: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductPage {
  items: Product[];
  total: number;
  skip: number;
  take: number;
}

export interface ListProductsQuery {
  search?: string;
  includeInactive?: boolean;
  skip?: number;
  take?: number;
}

export interface CreateProductInput {
  sku: string;
  name: string;
  description?: string;
  priceCents: number;
  taxRateBps: number;
  currencyCode?: string;
  unit?: string;
  trackInventory?: boolean;
}

@Injectable({ providedIn: 'root' })
export class CatalogApiService {
  private readonly auth = inject(AuthClientService);
  private readonly apiBaseUrl = '/api';

  async listProducts(query: ListProductsQuery = {}): Promise<ProductPage> {
    const params = new URLSearchParams();
    if (query.search?.trim()) params.set('search', query.search.trim());
    if (query.includeInactive) params.set('includeInactive', 'true');
    if (query.skip !== undefined) params.set('skip', String(query.skip));
    if (query.take !== undefined) params.set('take', String(query.take));
    const suffix = params.toString();
    return this.request<ProductPage>(`/products${suffix ? `?${suffix}` : ''}`);
  }

  async createProduct(input: CreateProductInput): Promise<Product> {
    return this.request<Product>('/products', {
      method: 'POST',
      ...this.json(input),
    });
  }

  async updateProduct(
    productId: string,
    input: { name: string; priceCents: number },
  ): Promise<Product> {
    return this.request<Product>(`/products/${productId}`, {
      method: 'PATCH',
      ...this.json(input),
    });
  }

  async setProductStatus(productId: string, isActive: boolean): Promise<void> {
    await this.request(`/products/${productId}/status`, {
      method: 'PATCH',
      ...this.json({ isActive }),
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
