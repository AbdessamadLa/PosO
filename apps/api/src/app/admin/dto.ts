import {
  IsArray,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export const ASSIGNABLE_PERMISSION_KEYS = [
  'orders.read',
  'orders.create',
  'orders.refund',
  'products.read',
  'products.manage',
  'users.manage',
  'settings.manage',
] as const;

export type AssignablePermissionKey =
  (typeof ASSIGNABLE_PERMISSION_KEYS)[number];

export class CreateUserDto {
  @IsEmail()
  @MaxLength(320)
  email!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  displayName!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(200)
  password!: string;

  @IsOptional()
  @IsUUID()
  roleId?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;
}

export class UpdateUserStatusDto {
  @IsIn(['active', 'suspended'])
  status!: 'active' | 'suspended';
}

export class AssignRoleDto {
  @IsUUID()
  roleId!: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;
}

export class CreateRoleDto {
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsArray()
  @IsIn(ASSIGNABLE_PERMISSION_KEYS, { each: true })
  permissions?: AssignablePermissionKey[];
}

export class UpdateRolePermissionsDto {
  @IsOptional()
  @IsArray()
  @IsIn(ASSIGNABLE_PERMISSION_KEYS, { each: true })
  permissions?: AssignablePermissionKey[];
}
