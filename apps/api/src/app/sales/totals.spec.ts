import { sumLines, taxInclusiveLine } from './totals';

describe('tax-inclusive totals', () => {
  it('extracts Moroccan VAT from a tax-inclusive price', () => {
    expect(
      taxInclusiveLine({ unitPriceCents: 1200, quantity: 1, taxRateBps: 2000 }),
    ).toEqual({
      subtotalCents: 1000,
      taxCents: 200,
      totalCents: 1200,
    });
  });

  it('rounds per line and keeps the gross amount authoritative', () => {
    expect(
      taxInclusiveLine({ unitPriceCents: 1000, quantity: 3, taxRateBps: 1000 }),
    ).toEqual({
      subtotalCents: 2727,
      taxCents: 273,
      totalCents: 3000,
    });
  });

  it('sums line totals without rounding drift', () => {
    const totals = sumLines([
      { subtotalCents: 1000, taxCents: 200, totalCents: 1200 },
      { subtotalCents: 2727, taxCents: 273, totalCents: 3000 },
    ]);

    expect(totals).toEqual({
      subtotalCents: 3727,
      taxCents: 473,
      totalCents: 4200,
    });
  });
});
