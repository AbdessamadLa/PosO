import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { ReceiptApiService, type Receipt } from './receipt-api.service';
import { ReceiptView } from './receipt-view';

const receipt: Receipt = {
  id: 'receipt-1',
  businessId: 'business-1',
  branchId: 'branch-1',
  saleId: 'sale-1',
  receiptNumber: 'SL-20261219-ABC12345',
  status: 'issued',
  currencyCode: 'MAD',
  subtotalCents: 1000,
  taxCents: 200,
  totalCents: 1200,
  discountCents: 0,
  issuedAt: '2026-12-19T10:30:00.000Z',
  createdBy: 'user-1',
  createdAt: '2026-12-19T10:30:00.000Z',
  payload: {
    business: {
      name: 'Café Demo',
      legalName: 'Café Demo SARL',
      currencyCode: 'MAD',
    },
    branch: {
      name: 'Main branch',
      addressLine1: '12 Rue Example',
      city: 'Casablanca',
      postalCode: '20000',
      countryCode: 'MA',
    },
    sale: {
      saleNumber: 'SL-20261219-ABC12345',
      status: 'completed',
      currencyCode: 'MAD',
      issuedAt: '2026-12-19T10:30:00.000Z',
    },
    lines: [
      {
        sku: 'COFFEE-01',
        name: 'Café Noir',
        quantity: 1,
        unitPriceCents: 1000,
        taxRateBps: 2000,
        lineSubtotalCents: 1000,
        lineTaxCents: 200,
        lineTotalCents: 1200,
      },
    ],
    payments: [
      {
        method: 'cash',
        amountCents: 1200,
        reference: null,
        paidAt: '2026-12-19T10:30:00.000Z',
      },
    ],
    totals: {
      subtotalCents: 1000,
      taxCents: 200,
      totalCents: 1200,
      discountCents: 0,
    },
  },
};

describe('ReceiptView', () => {
  const getBySale = vi.fn(async () => receipt);

  beforeEach(async () => {
    getBySale.mockClear();
    await TestBed.configureTestingModule({
      imports: [ReceiptView],
      providers: [
        { provide: ReceiptApiService, useValue: { getBySale } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: () => 'sale-1' } } },
        },
      ],
    }).compileComponents();
  });

  it('loads and renders the immutable receipt snapshot', async () => {
    const fixture = TestBed.createComponent(ReceiptView);
    await fixture.whenStable();
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(getBySale).toHaveBeenCalledWith('sale-1');
    expect(compiled.textContent).toContain('SL-20261219-ABC12345');
    expect(compiled.textContent).toContain('Café Demo');
    expect(compiled.textContent).toContain('COFFEE-01');
    expect(compiled.textContent).toContain('12.00 MAD');
    expect(compiled.textContent).toContain('Espèces');
  });
});
