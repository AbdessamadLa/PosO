import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  CreateRoleDto,
  CreateUserDto,
  ListUsersQueryDto,
  ResetUserPasswordDto,
  UpdateRolePermissionsDto,
  UpdateUserDto,
} from './dto';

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

  it('rejects short reset passwords and invalid user edits', async () => {
    const reset = plainToInstance(ResetUserPasswordDto, {
      password: 'short',
    });
    const update = plainToInstance(UpdateUserDto, {
      email: 'not-an-email',
      displayName: '',
    });

    await expect(
      validate(reset).then((errors) => errors[0].property),
    ).resolves.toBe('password');
    await expect(
      validate(update).then((errors) => errors.map((error) => error.property)),
    ).resolves.toEqual(expect.arrayContaining(['email', 'displayName']));
  });

  it('coerces and validates list query parameters', async () => {
    const dto = plainToInstance(ListUsersQueryDto, {
      search: 'cashier',
      skip: '10',
      take: '25',
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
    expect(dto.skip).toBe(10);
    expect(dto.take).toBe(25);

    const bad = plainToInstance(ListUsersQueryDto, { take: '999' });
    await expect(
      validate(bad).then((errors) => errors.map((error) => error.property)),
    ).resolves.toContain('take');
  });
});
