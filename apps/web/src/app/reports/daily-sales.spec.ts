import { TestBed } from '@angular/core/testing';
import {
  DailySalesApiService,
  type DailySalesReport,
} from './daily-sales-api.service';
import { DailySales } from './daily-sales';

const report: DailySalesReport = {
  businessId: 'business-1',
  date: '2026-12-19',
  timezone: 'Africa/Casablanca',
  currencyCode: 'MAD',
  saleCount: 2,
  subtotalCents: 3000,
  taxCents: 700,
  totalCents: 3700,
  discountCents: 0,
  payments: [
    { method: 'card', count: 1, totalCents: 1500 },
    { method: 'cash', count: 2, totalCents: 2200 },
  ],
};

describe('DailySales', () => {
  const getDailySales = vi.fn(async () => report);

  beforeEach(async () => {
    getDailySales.mockClear();
    await TestBed.configureTestingModule({
      imports: [DailySales],
      providers: [
        { provide: DailySalesApiService, useValue: { getDailySales } },
      ],
    }).compileComponents();
  });

  it('renders the daily sales report from the API', async () => {
    const fixture = TestBed.createComponent(DailySales);
    await fixture.whenStable();
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(getDailySales).toHaveBeenCalledTimes(1);
    expect(compiled.textContent).toContain('37.00 MAD');
    expect(compiled.textContent).toContain('Africa/Casablanca');
    expect(compiled.textContent).toContain('Espèces');
    expect(compiled.textContent).toContain('Carte');
  });

  it('reloads when the selected date changes', async () => {
    const fixture = TestBed.createComponent(DailySales);
    await fixture.whenStable();
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    const input = compiled.querySelector(
      'input[name="date"]',
    ) as HTMLInputElement;

    input.value = '2026-12-19';
    input.dispatchEvent(new Event('input'));
    (
      compiled.querySelector('button[type="submit"]') as HTMLButtonElement
    ).click();
    await fixture.whenStable();
    await fixture.whenStable();

    expect(getDailySales).toHaveBeenLastCalledWith('2026-12-19');
  });
});
