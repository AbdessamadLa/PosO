import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { I18nService } from 'ui';
import {
  CatalogApiService,
  type Product,
} from '../catalog/catalog-api.service';
import {
  InventoryApiService,
  type StockBalance,
  type StockLocation,
  type StockMovement,
  type StockMovementType,
} from './inventory-api.service';

@Component({
  selector: 'app-inventory-stock',
  imports: [FormsModule],
  templateUrl: './inventory-stock.html',
  styleUrl: './inventory-stock.scss',
})
export class InventoryStock implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly api = inject(InventoryApiService);
  private readonly catalog = inject(CatalogApiService);

  protected readonly locations = signal<StockLocation[]>([]);
  protected readonly products = signal<Product[]>([]);
  protected readonly balances = signal<StockBalance[]>([]);
  protected readonly movements = signal<StockMovement[]>([]);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected newCode = '';
  protected newName = '';
  protected productId = '';
  protected locationId = '';
  protected quantityDelta = 0;
  protected reference = '';

  ngOnInit(): void {
    void this.load();
  }

  protected async createLocation(form: NgForm): Promise<void> {
    if (!this.newCode.trim() || !this.newName.trim()) return;
    await this.run(async () => {
      await this.api.createLocation({
        code: this.newCode,
        name: this.newName,
      });
      form.resetForm();
      this.newCode = '';
      this.newName = '';
    });
  }

  protected async adjustStock(form: NgForm): Promise<void> {
    if (!this.productId || !this.locationId || this.quantityDelta === 0) return;
    await this.run(async () => {
      await this.api.adjustStock({
        productId: this.productId,
        locationId: this.locationId,
        quantityDelta: this.quantityDelta,
        reference: this.reference || undefined,
      });
      form.resetForm();
      this.productId = '';
      this.locationId = '';
      this.quantityDelta = 0;
      this.reference = '';
    });
  }

  protected movementLabel(type: StockMovementType): string {
    if (type === 'receipt') return this.i18n.t('inventory.receipt');
    if (type === 'adjustment') return this.i18n.t('inventory.adjustment');
    return this.i18n.t('inventory.sale');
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
      const [locations, balances, movements, catalog] = await Promise.all([
        this.api.listLocations(),
        this.api.listBalances(),
        this.api.listMovements(),
        this.catalog.listProducts({ take: 200 }),
      ]);
      this.locations.set(locations);
      this.balances.set(balances);
      this.movements.set(movements);
      this.products.set(
        catalog.items.filter((product) => product.trackInventory),
      );
      if (!this.locationId) {
        this.locationId =
          locations.find((location) => location.isActive)?.id ?? '';
      }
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
