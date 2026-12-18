import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateProductDto, ListProductsQueryDto } from './dto';

describe('catalog DTOs', () => {
  it('accepts a valid product', async () => {
    const dto = plainToInstance(CreateProductDto, {
      sku: 'coffee-01',
      name: 'Cafe Noir',
      priceCents: 1500,
      taxRateBps: 2000,
      currencyCode: 'MAD',
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('rejects invalid prices, tax rates, and currency', async () => {
    const dto = plainToInstance(CreateProductDto, {
      sku: '',
      name: 'x',
      priceCents: -1,
      taxRateBps: 20000,
      currencyCode: 'mad',
    });

    await expect(
      validate(dto).then((errors) => errors.map((error) => error.property)),
    ).resolves.toEqual(
      expect.arrayContaining([
        'sku',
        'name',
        'priceCents',
        'taxRateBps',
        'currencyCode',
      ]),
    );
  });

  it('coerces and validates list query parameters', async () => {
    const dto = plainToInstance(ListProductsQueryDto, {
      search: 'cafe',
      skip: '10',
      take: '25',
      includeInactive: 'false',
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
    expect(dto.skip).toBe(10);
    expect(dto.take).toBe(25);
    expect(dto.includeInactive).toBe(false);

    const bad = plainToInstance(ListProductsQueryDto, { take: '500' });
    await expect(
      validate(bad).then((errors) => errors.map((error) => error.property)),
    ).resolves.toContain('take');
  });
});
