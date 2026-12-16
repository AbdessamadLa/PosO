import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateRoleDto, CreateUserDto, UpdateRolePermissionsDto } from './dto';

describe('admin DTOs', () => {
  it('rejects malformed user input', async () => {
    const dto = plainToInstance(CreateUserDto, {
      email: 'not-an-email',
      displayName: 'x',
      password: 'short',
      roleId: 'not-a-uuid',
    });

    const errors = await validate(dto);
    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining(['email', 'displayName', 'password', 'roleId']),
    );
  });

  it('accepts a valid user input', async () => {
    const dto = plainToInstance(CreateUserDto, {
      email: 'cashier@demo.local',
      displayName: 'Cashier',
      password: 'ChangeMe123!',
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('rejects unknown permission keys', async () => {
    const dto = plainToInstance(UpdateRolePermissionsDto, {
      permissions: ['orders.delete'],
    });

    const errors = await validate(dto);
    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('permissions');
  });

  it('accepts assignable permissions on role creation', async () => {
    const dto = plainToInstance(CreateRoleDto, {
      code: 'cashier',
      name: 'Cashier',
      permissions: ['orders.read', 'orders.create'],
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
  });
});
