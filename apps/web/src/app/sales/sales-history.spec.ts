import { TestBed } from '@angular/core/testing';
import { SalesApiService, type Sale, type SalePage } from './sales-api.service';
import { SalesHistory } from './sales-history';

const sale: Sale = {
  id: 'sale-1',
  businessId: 'business-1',
  branchId: 'branch-1',
  orderId: 'order-1',
  saleNumber: 'SL-20261219-ABC12345',
  status: 'completed',
  currencyCode: 'MAD',
  subtotalCents: 1000,
  taxCents: 200,
  totalCents: 1200,
  discountCents: 0,
  idempotencyKey: 'checkout-order-1',
  createdBy: 'user-1',
  createdAt: '2026-12-19T10:30:00.000Z',
  lines: [
    {
      id: 'line-1',
      sku: 'COFFEE-01',
      name: 'Café Noir',
      quantity: 2,
      unitPriceCents: 500,
      taxRateBps: 2000,
      lineSubtotalCents: 1000,
      lineTaxCents: 200,
      lineTotalCents: 1200,
    },
  ],
  payments: [
    {
      id: 'payment-1',
      method: 'cash',
      amountCents: 1200,
      reference: null,
      createdBy: 'user-1',
      createdAt: '2026-12-19T10:30:00.000Z',
    },
  ],
};

const page: SalePage = { items: [sale], total: 1, skip: 0, take: 20 };

describe('SalesHistory', () => {
  const getSale = vi.fn(async () => sale);
  const api = {
    listSales: async () => page,
    getSale,
  };

  beforeEach(async () => {
    getSale.mockClear();
    await TestBed.configureTestingModule({
      imports: [SalesHistory],
      providers: [{ provide: SalesApiService, useValue: api }],
    }).compileComponents();
  });

  it('renders sales from the sales API', async () => {
    const fixture = TestBed.createComponent(SalesHistory);
    await fixture.whenStable();
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.textContent).toContain('SL-20261219-ABC12345');
    expect(compiled.textContent).toContain('12.00 MAD');
    expect(compiled.textContent).toContain('2');
  });

  it('loads sale detail through the API', async () => {
    const fixture = TestBed.createComponent(SalesHistory);
    await fixture.whenStable();
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    const button = Array.from(compiled.querySelectorAll('button')).find(
      (entry) => entry.textContent?.includes('Détails'),
    );

    button?.click();
    await fixture.whenStable();
    await fixture.whenStable();

    expect(getSale).toHaveBeenCalledWith('sale-1');
    expect(compiled.textContent).toContain('COFFEE-01');
    expect(compiled.textContent).toContain('Espèces');
  });
});
