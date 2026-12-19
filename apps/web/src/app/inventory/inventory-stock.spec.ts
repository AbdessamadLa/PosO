import { TestBed } from '@angular/core/testing';
import {
  CatalogApiService,
  type Product,
  type ProductPage,
} from '../catalog/catalog-api.service';
import {
  InventoryApiService,
  type StockBalance,
  type StockLocation,
  type StockMovement,
} from './inventory-api.service';
import { InventoryStock } from './inventory-stock';

const location: StockLocation = {
  id: 'location-1',
  businessId: 'business-1',
  branchId: 'branch-1',
  code: 'MAIN',
  name: 'Main storage',
  isActive: true,
  createdAt: '2026-12-19T10:00:00.000Z',
  updatedAt: '2026-12-19T10:00:00.000Z',
};

const product: Product = {
  id: 'product-1',
  sku: 'COFFEE-01',
  name: 'Café Noir',
  description: null,
  priceCents: 1000,
  taxRateBps: 2000,
  currencyCode: 'MAD',
  unit: 'piece',
  isActive: true,
  trackInventory: true,
  createdAt: '2026-12-19T00:00:00.000Z',
  updatedAt: '2026-12-19T00:00:00.000Z',
};

const balance: StockBalance = {
  businessId: 'business-1',
  productId: product.id,
  locationId: location.id,
  quantityOnHand: 5,
  updatedAt: '2026-12-19T10:05:00.000Z',
  product: { sku: product.sku, name: product.name, unit: product.unit },
  location: { code: location.code, name: location.name },
};

const movement: StockMovement = {
  id: 'movement-1',
  branchId: 'branch-1',
  locationId: location.id,
  productId: product.id,
  saleId: null,
  type: 'receipt',
  quantityDelta: 5,
  quantityAfter: 5,
  reference: 'PO-1',
  note: null,
  createdBy: 'user-1',
  createdAt: '2026-12-19T10:05:00.000Z',
  product: { sku: product.sku, name: product.name },
  location: { code: location.code, name: location.name },
  sale: null,
};

const catalogPage: ProductPage = {
  items: [product],
  total: 1,
  skip: 0,
  take: 200,
};

describe('InventoryStock', () => {
  const adjustStock = vi.fn(async () => movement);
  const api = {
    listLocations: async () => [location],
    createLocation: async () => location,
    listBalances: async () => [balance],
    listMovements: async () => [movement],
    adjustStock,
  };
  const catalog = {
    listProducts: async () => catalogPage,
  };

  beforeEach(async () => {
    adjustStock.mockClear();
    await TestBed.configureTestingModule({
      imports: [InventoryStock],
      providers: [
        { provide: InventoryApiService, useValue: api },
        { provide: CatalogApiService, useValue: catalog },
      ],
    }).compileComponents();
  });

  it('renders stock balances and movements', async () => {
    const fixture = TestBed.createComponent(InventoryStock);
    await fixture.whenStable();
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.textContent).toContain('COFFEE-01');
    expect(compiled.textContent).toContain('5');
    expect(compiled.textContent).toContain('Entrée');
  });

  it('posts a stock adjustment through the API', async () => {
    const fixture = TestBed.createComponent(InventoryStock);
    await fixture.whenStable();
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    const productSelect = compiled.querySelector(
      'select[name="adjustProduct"]',
    ) as HTMLSelectElement;
    const locationSelect = compiled.querySelector(
      'select[name="adjustLocation"]',
    ) as HTMLSelectElement;
    const quantityInput = compiled.querySelector(
      'input[name="quantityDelta"]',
    ) as HTMLInputElement;
    productSelect.value = 'product-1';
    productSelect.dispatchEvent(new Event('change'));
    locationSelect.value = 'location-1';
    locationSelect.dispatchEvent(new Event('change'));
    quantityInput.value = '3';
    quantityInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const button = Array.from(compiled.querySelectorAll('button')).find(
      (entry) => entry.textContent?.trim() === 'Ajuster le stock',
    );

    button?.click();
    await fixture.whenStable();
    await fixture.whenStable();

    expect(adjustStock).toHaveBeenCalledWith({
      productId: 'product-1',
      locationId: 'location-1',
      quantityDelta: 3,
      reference: undefined,
    });
  });
});
