import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthClientService } from 'auth-client';
import { I18nService } from 'ui';

interface PosProduct {
  id: string;
  sku: string;
  name: string;
  priceCents: number;
  taxRateBps: number;
  currencyCode: string;
  isActive: boolean;
}

interface CartLine {
  productId: string;
  sku: string;
  name: string;
  unitPriceCents: number;
  quantity: number;
}

interface CreatedOrder {
  id: string;
  totalCents: number;
}

interface CompletedSale {
  id: string;
  saleNumber: string;
  totalCents: number;
}

@Component({
  selector: 'pos-terminal',
  imports: [FormsModule],
  templateUrl: './pos-terminal.html',
  styleUrl: './pos-terminal.scss',
})
export class PosTerminal {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthClientService);

  protected readonly permissions = signal<string[]>([]);
  protected readonly products = signal<PosProduct[]>([]);
  protected readonly cart = signal<CartLine[]>([]);
  protected readonly cartTotalCents = computed(() =>
    this.cart().reduce(
      (sum, line) => sum + line.unitPriceCents * line.quantity,
      0,
    ),
  );
  protected readonly loadingProducts = signal(true);
  protected readonly checkoutBusy = signal(false);
  protected readonly saleError = signal<string | null>(null);
  protected readonly lastSale = signal<CompletedSale | null>(null);
  protected readonly showPinSetup = signal(false);
  protected readonly pinBusy = signal(false);
  protected readonly pinError = signal<string | null>(null);

  protected currentPassword = '';
  protected newPin = '';
  protected paymentMethod: 'cash' | 'card' = 'cash';

  constructor() {
    void this.loadPermissions();
    void this.loadProducts();
  }

  protected can(permission: string): boolean {
    return this.permissions().includes(permission);
  }

  protected workspaceName(): string {
    return this.auth.session()?.workspace.name ?? '';
  }

  protected displayName(): string {
    return this.auth.session()?.user.displayName ?? '';
  }

  protected addToCart(product: PosProduct): void {
    this.lastSale.set(null);
    this.cart.update((lines) => {
      const existing = lines.find((line) => line.productId === product.id);
      if (existing) {
        return lines.map((line) =>
          line.productId === product.id
            ? { ...line, quantity: line.quantity + 1 }
            : line,
        );
      }
      return [
        ...lines,
        {
          productId: product.id,
          sku: product.sku,
          name: product.name,
          unitPriceCents: product.priceCents,
          quantity: 1,
        },
      ];
    });
  }

  protected changeQuantity(productId: string, delta: number): void {
    this.lastSale.set(null);
    this.cart.update((lines) =>
      lines
        .map((line) =>
          line.productId === productId
            ? { ...line, quantity: line.quantity + delta }
            : line,
        )
        .filter((line) => line.quantity > 0),
    );
  }

  protected async checkout(): Promise<void> {
    if (
      this.checkoutBusy() ||
      this.cart().length === 0 ||
      !this.can('orders.create')
    ) {
      return;
    }
    this.checkoutBusy.set(true);
    this.saleError.set(null);
    this.lastSale.set(null);
    try {
      const order = await this.request<CreatedOrder>('/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderType: 'counter',
          items: this.cart().map((line) => ({
            productId: line.productId,
            quantity: line.quantity,
          })),
        }),
      });
      const sale = await this.request<CompletedSale>(
        `/orders/${order.id}/checkout`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            idempotencyKey: this.newIdempotencyKey(),
            payments: [
              { method: this.paymentMethod, amountCents: order.totalCents },
            ],
          }),
        },
      );
      this.lastSale.set(sale);
      this.cart.set([]);
    } catch (error) {
      this.saleError.set(
        error instanceof Error ? error.message : this.i18n.t('auth.failed'),
      );
    } finally {
      this.checkoutBusy.set(false);
    }
  }

  protected money(cents: number): string {
    return (cents / 100).toFixed(2);
  }

  protected togglePinSetup(): void {
    this.showPinSetup.update((value) => !value);
    this.pinError.set(null);
    this.currentPassword = '';
    this.newPin = '';
  }

  protected async savePin(): Promise<void> {
    await this.runPinAction(async () => {
      await this.auth.setPin('/api', {
        currentPassword: this.currentPassword,
        pin: this.newPin,
      });
      this.showPinSetup.set(false);
      this.currentPassword = '';
      this.newPin = '';
    });
  }

  protected async removePin(): Promise<void> {
    await this.runPinAction(async () => {
      await this.auth.clearPin('/api', this.currentPassword);
      this.showPinSetup.set(false);
      this.currentPassword = '';
      this.newPin = '';
    });
  }

  private newIdempotencyKey(): string {
    const uuid =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `pos-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    return `sale-${uuid}`;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await this.auth.apiFetch('/api', path, init);
    if (!response.ok) {
      throw new Error(`HTTP_${response.status}`);
    }
    return (await response.json()) as T;
  }

  private async runPinAction(action: () => Promise<void>): Promise<void> {
    this.pinBusy.set(true);
    this.pinError.set(null);
    try {
      await action();
    } catch (error) {
      this.pinError.set(
        error instanceof Error ? error.message : this.i18n.t('auth.failed'),
      );
    } finally {
      this.pinBusy.set(false);
    }
  }

  private async loadPermissions(): Promise<void> {
    const session = this.auth.session();
    if (!session) return;
    try {
      const response = await this.auth.apiFetch('/api', '/auth/permissions');
      if (!response.ok) return;
      const body = (await response.json()) as { permissions: string[] };
      this.permissions.set(body.permissions ?? []);
    } catch {
      // Offline POS: keep the terminal usable with cached session context.
    }
  }

  private async loadProducts(): Promise<void> {
    this.loadingProducts.set(true);
    try {
      const response = await this.auth.apiFetch('/api', '/products');
      if (!response.ok) return;
      const body = (await response.json()) as {
        items?: PosProduct[];
      };
      this.products.set(
        (body.items ?? []).filter((product) => product.isActive),
      );
    } catch {
      // Offline POS: product cache hydration is handled by the sync layer later.
    } finally {
      this.loadingProducts.set(false);
    }
  }
}
