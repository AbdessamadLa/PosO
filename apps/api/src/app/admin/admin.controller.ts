import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentAuth } from '../auth/current-auth.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import type { AccessTokenPayload } from '../auth/token.service';
import { AdminService } from './admin.service';
import {
  ASSIGNABLE_PERMISSION_KEYS,
  AssignRoleDto,
  CreateRoleDto,
  CreateUserDto,
  UpdateRolePermissionsDto,
  UpdateUserStatusDto,
} from './dto';

@Controller('admin')
@UseGuards(AccessTokenGuard, PermissionsGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('permissions/catalog')
  @RequirePermissions('users.manage')
  permissionCatalog() {
    return { permissions: ASSIGNABLE_PERMISSION_KEYS };
  }

  @Get('users')
  @RequirePermissions('users.manage')
  listUsers(@CurrentAuth() auth: AccessTokenPayload) {
    return this.admin.listUsers(auth.biz);
  }

  @Post('users')
  @RequirePermissions('users.manage')
  createUser(
    @CurrentAuth() auth: AccessTokenPayload,
    @Body() body: CreateUserDto,
  ) {
    return this.admin.createUser(auth, body);
  }

  @Patch('users/:userId/status')
  @RequirePermissions('users.manage')
  setUserStatus(
    @CurrentAuth() auth: AccessTokenPayload,
    @Param('userId') userId: string,
    @Body() body: UpdateUserStatusDto,
  ) {
    return this.admin.setUserStatus(auth, userId, body);
  }

  @Post('users/:userId/roles')
  @RequirePermissions('users.manage')
  assignRole(
    @CurrentAuth() auth: AccessTokenPayload,
    @Param('userId') userId: string,
    @Body() body: AssignRoleDto,
  ) {
    return this.admin.assignRole(auth, userId, body);
  }

  @Delete('users/:userId/roles/:assignmentId')
  @RequirePermissions('users.manage')
  removeRole(
    @CurrentAuth() auth: AccessTokenPayload,
    @Param('userId') userId: string,
    @Param('assignmentId') assignmentId: string,
  ) {
    return this.admin.removeRole(auth, userId, assignmentId);
  }

  @Get('roles')
  @RequirePermissions('users.manage')
  listRoles(@CurrentAuth() auth: AccessTokenPayload) {
    return this.admin.listRoles(auth.biz);
  }

  @Post('roles')
  @RequirePermissions('users.manage')
  createRole(
    @CurrentAuth() auth: AccessTokenPayload,
    @Body() body: CreateRoleDto,
  ) {
    return this.admin.createRole(auth, body);
  }

  @Patch('roles/:roleId/permissions')
  @RequirePermissions('users.manage')
  setRolePermissions(
    @CurrentAuth() auth: AccessTokenPayload,
    @Param('roleId') roleId: string,
    @Body() body: UpdateRolePermissionsDto,
  ) {
    return this.admin.setRolePermissions(auth, roleId, body);
  }
}
