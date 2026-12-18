import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Query,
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
  ListAuditLogsQueryDto,
  ListUsersQueryDto,
  ResetUserPasswordDto,
  UpdateRolePermissionsDto,
  UpdateUserDto,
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
  listUsers(
    @CurrentAuth() auth: AccessTokenPayload,
    @Query() query: ListUsersQueryDto,
  ) {
    return this.admin.listUsers(auth.biz, query);
  }

  @Post('users')
  @RequirePermissions('users.manage')
  createUser(
    @CurrentAuth() auth: AccessTokenPayload,
    @Body() body: CreateUserDto,
  ) {
    return this.admin.createUser(auth, body);
  }

  @Patch('users/:userId')
  @RequirePermissions('users.manage')
  updateUser(
    @CurrentAuth() auth: AccessTokenPayload,
    @Param('userId') userId: string,
    @Body() body: UpdateUserDto,
  ) {
    return this.admin.updateUser(auth, userId, body);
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

  @Post('users/:userId/reset-password')
  @RequirePermissions('users.manage')
  resetUserPassword(
    @CurrentAuth() auth: AccessTokenPayload,
    @Param('userId') userId: string,
    @Body() body: ResetUserPasswordDto,
  ) {
    return this.admin.resetUserPassword(auth, userId, body);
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

  @Get('audit')
  @RequirePermissions('users.manage')
  listAuditLogs(
    @CurrentAuth() auth: AccessTokenPayload,
    @Query() query: ListAuditLogsQueryDto,
  ) {
    return this.admin.listAuditLogs(auth.biz, query);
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
