import { TestBed } from '@angular/core/testing';
import {
  CatalogApiService,
  type Product,
  type ProductPage,
} from './catalog-api.service';
import { CatalogProducts } from './catalog-products';

const product: Product = {
  id: 'product-1',
  sku: 'COFFEE-01',
  name: 'Café Noir',
  description: null,
  priceCents: 1500,
  taxRateBps: 2000,
  currencyCode: 'MAD',
  unit: 'piece',
  isActive: true,
  trackInventory: false,
  createdAt: '2026-12-18T00:00:00.000Z',
  updatedAt: '2026-12-18T00:00:00.000Z',
};

const page: ProductPage = { items: [product], total: 1, skip: 0, take: 20 };

describe('CatalogProducts', () => {
  const setProductStatus = vi.fn(async () => undefined);
  const api = {
    listProducts: async () => page,
    createProduct: async () => product,
    updateProduct: async () => product,
    setProductStatus,
  };

  beforeEach(async () => {
    setProductStatus.mockClear();
    await TestBed.configureTestingModule({
      imports: [CatalogProducts],
      providers: [{ provide: CatalogApiService, useValue: api }],
    }).compileComponents();
  });

  it('renders products from the catalog API', async () => {
    const fixture = TestBed.createComponent(CatalogProducts);
    await fixture.whenStable();
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.textContent).toContain('COFFEE-01');
    expect(compiled.textContent).toContain('Café Noir');
    expect(compiled.textContent).toContain('15.00 MAD');
  });

  it('deactivates a product through the API', async () => {
    const fixture = TestBed.createComponent(CatalogProducts);
    await fixture.whenStable();
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    const button = Array.from(compiled.querySelectorAll('button')).find(
      (entry) => entry.textContent?.includes('Désactiver'),
    );

    button?.click();
    await fixture.whenStable();

    expect(setProductStatus).toHaveBeenCalledWith('product-1', false);
  });
});
