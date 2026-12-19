import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  AdjustStockDto,
  CreateStockLocationDto,
  ListMovementsQueryDto,
  ListStockQueryDto,
} from './dto';

const uuid = '3f3f3f3f-1111-7111-8111-111111111111';

describe('inventory DTOs', () => {
  it('accepts a valid stock location', async () => {
    const dto = plainToInstance(CreateStockLocationDto, {
      code: 'MAIN',
      name: 'Main storage',
      branchId: uuid,
    });

    expect(await validate(dto)).toEqual([]);
  });

  it('rejects invalid location codes', async () => {
    const dto = plainToInstance(CreateStockLocationDto, {
      code: 'bad code',
      name: '',
    });

    const errors = await validate(dto);
    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining(['code', 'name']),
    );
  });

  it('accepts a valid adjustment', async () => {
    const dto = plainToInstance(AdjustStockDto, {
      productId: uuid,
      locationId: uuid,
      quantityDelta: -2,
      reference: 'COUNT-1',
    });

    expect(await validate(dto)).toEqual([]);
  });

  it('rejects invalid adjustment quantities', async () => {
    const dto = plainToInstance(AdjustStockDto, {
      productId: 'not-a-uuid',
      locationId: uuid,
      quantityDelta: 1.5,
    });

    const errors = await validate(dto);
    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining(['productId', 'quantityDelta']),
    );
  });

  it('transforms and validates list query numbers', async () => {
    const query = plainToInstance(ListStockQueryDto, { skip: '2', take: '25' });

    expect(query).toMatchObject({ skip: 2, take: 25 });
    expect(await validate(query)).toEqual([]);
  });

  it('validates the optional sale filter on movement queries', async () => {
    const valid = plainToInstance(ListMovementsQueryDto, { saleId: uuid });
    const invalid = plainToInstance(ListMovementsQueryDto, { saleId: 'bad' });

    expect(await validate(valid)).toEqual([]);
    expect((await validate(invalid)).map((error) => error.property)).toContain(
      'saleId',
    );
  });
});
