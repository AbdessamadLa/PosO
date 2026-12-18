import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { I18nService } from 'ui';
import { CatalogApiService, type Product } from './catalog-api.service';

@Component({
  selector: 'app-catalog-products',
  imports: [FormsModule],
  templateUrl: './catalog-products.html',
  styleUrl: './catalog-products.scss',
})
export class CatalogProducts implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly api = inject(CatalogApiService);

  protected readonly products = signal<Product[]>([]);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly total = signal(0);
  protected readonly page = signal(0);
  protected readonly pageSize = 20;
  protected readonly includeInactive = signal(false);

  protected search = '';
  protected sku = '';
  protected name = '';
  protected description = '';
  protected priceMad = 0;
  protected taxRatePercent = 20;
  protected unit = 'piece';
  protected trackInventory = false;

  protected editProductId: string | null = null;
  protected editName = '';
  protected editPriceMad = 0;

  ngOnInit(): void {
    void this.load();
  }

  protected async create(form: NgForm): Promise<void> {
    if (!this.sku.trim() || this.name.trim().length < 2 || this.priceMad <= 0) {
      return;
    }
    await this.run(async () => {
      await this.api.createProduct({
        sku: this.sku,
        name: this.name,
        description: this.description || undefined,
        priceCents: Math.round(this.priceMad * 100),
        taxRateBps: Math.round(this.taxRatePercent * 100),
        unit: this.unit || 'piece',
        trackInventory: this.trackInventory,
      });
      form.resetForm();
      this.sku = '';
      this.name = '';
      this.description = '';
      this.priceMad = 0;
      this.taxRatePercent = 20;
      this.unit = 'piece';
      this.trackInventory = false;
    });
  }

  protected applySearch(): void {
    this.page.set(0);
    void this.load();
  }

  protected changePage(delta: number): void {
    const next = this.page() + delta;
    if (next < 0 || (delta > 0 && next * this.pageSize >= this.total())) return;
    this.page.set(next);
    void this.load();
  }

  protected startEdit(product: Product): void {
    this.editProductId = product.id;
    this.editName = product.name;
    this.editPriceMad = product.priceCents / 100;
  }

  protected cancelEdit(): void {
    this.editProductId = null;
  }

  protected async saveEdit(): Promise<void> {
    const productId = this.editProductId;
    if (
      !productId ||
      this.editName.trim().length < 2 ||
      this.editPriceMad <= 0
    ) {
      return;
    }
    await this.run(async () => {
      await this.api.updateProduct(productId, {
        name: this.editName,
        priceCents: Math.round(this.editPriceMad * 100),
      });
      this.editProductId = null;
    });
  }

  protected async toggleStatus(product: Product): Promise<void> {
    await this.run(async () => {
      await this.api.setProductStatus(product.id, !product.isActive);
    });
  }

  protected money(cents: number): string {
    return (cents / 100).toFixed(2);
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const page = await this.api.listProducts({
        search: this.search,
        includeInactive: this.includeInactive(),
        skip: this.page() * this.pageSize,
        take: this.pageSize,
      });
      this.products.set(page.items);
      this.total.set(page.total);
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.loading.set(false);
    }
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
      await this.load();
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.busy.set(false);
    }
  }

  private message(error: unknown): string {
    return error instanceof Error ? error.message : 'HTTP_ERROR';
  }
}
