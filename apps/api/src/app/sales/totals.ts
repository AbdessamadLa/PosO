export interface TaxInclusiveLineInput {
  unitPriceCents: number;
  quantity: number;
  taxRateBps: number;
}

export interface LineTotals {
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
}

/**
 * Product prices are tax-inclusive (Moroccan retail convention). The net
 * amount is extracted from the gross amount using basis points.
 */
export function taxInclusiveLine(input: TaxInclusiveLineInput): LineTotals {
  const totalCents = input.unitPriceCents * input.quantity;
  const subtotalCents = Math.round(
    (totalCents * 10_000) / (10_000 + input.taxRateBps),
  );
  return {
    subtotalCents,
    taxCents: totalCents - subtotalCents,
    totalCents,
  };
}

export function sumLines(lines: LineTotals[]): LineTotals {
  return lines.reduce<LineTotals>(
    (sum, line) => ({
      subtotalCents: sum.subtotalCents + line.subtotalCents,
      taxCents: sum.taxCents + line.taxCents,
      totalCents: sum.totalCents + line.totalCents,
    }),
    { subtotalCents: 0, taxCents: 0, totalCents: 0 },
  );
}
