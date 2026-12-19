import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CheckoutOrderDto, CreateOrderDto, ListSalesQueryDto } from './dto';

describe('sales DTOs', () => {
  it('accepts a valid order and checkout request', async () => {
    const order = plainToInstance(CreateOrderDto, {
      orderType: 'counter',
      guestCount: 2,
      items: [
        { productId: 'bffbbbbb-bbbb-7bbb-8bbb-bbbbbbbbbbbb', quantity: 2 },
      ],
    });
    const checkout = plainToInstance(CheckoutOrderDto, {
      idempotencyKey: 'checkout-order-1',
      payments: [{ method: 'cash', amountCents: 2400 }],
    });

    await expect(validate(order)).resolves.toHaveLength(0);
    await expect(validate(checkout)).resolves.toHaveLength(0);
  });

  it('rejects empty orders, invalid quantities, and bad idempotency keys', async () => {
    const order = plainToInstance(CreateOrderDto, {
      items: [{ productId: 'not-a-uuid', quantity: 0 }],
    });
    const checkout = plainToInstance(CheckoutOrderDto, {
      idempotencyKey: 'bad key',
      payments: [{ method: 'wire', amountCents: -1 }],
    });

    await expect(
      validate(order).then((errors) => errors.map((error) => error.property)),
    ).resolves.toEqual(expect.arrayContaining(['items']));
    await expect(
      validate(checkout).then((errors) =>
        errors.map((error) => error.property),
      ),
    ).resolves.toEqual(expect.arrayContaining(['idempotencyKey', 'payments']));
  });

  it('coerces and validates sales list query parameters', async () => {
    const query = plainToInstance(ListSalesQueryDto, {
      skip: '5',
      take: '25',
    });

    await expect(validate(query)).resolves.toHaveLength(0);
    expect(query.skip).toBe(5);
    expect(query.take).toBe(25);

    const bad = plainToInstance(ListSalesQueryDto, { take: '500' });
    await expect(
      validate(bad).then((errors) => errors.map((error) => error.property)),
    ).resolves.toContain('take');
  });
});
