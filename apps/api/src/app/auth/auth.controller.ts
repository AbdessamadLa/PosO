import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { AccessTokenGuard } from './access-token.guard';
import { LoginThrottleGuard } from './login-throttle.guard';
import { CurrentAuth } from './current-auth.decorator';
import { PermissionsService } from './permissions.service';
import type { AccessTokenPayload } from './token.service';

interface LoginBody {
  workspaceSlug?: string;
  email?: string;
  password?: string;
}

interface RefreshBody {
  refreshToken?: string;
}

interface ChangePasswordBody {
  currentPassword?: string;
  newPassword?: string;
}

interface PinLoginBody {
  workspaceSlug?: string;
  email?: string;
  pin?: string;
}

interface SetPinBody {
  currentPassword?: string;
  pin?: string;
}

interface ClearPinBody {
  currentPassword?: string;
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly permissions: PermissionsService,
  ) {}

  @Post('login')
  @UseGuards(LoginThrottleGuard)
  async login(@Body() body: LoginBody) {
    return this.auth.login({
      workspaceSlug: body?.workspaceSlug ?? '',
      email: body?.email ?? '',
      password: body?.password ?? '',
    });
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(@Body() body: RefreshBody) {
    return this.auth.refresh(body?.refreshToken ?? '');
  }

  @Post('logout')
  @HttpCode(200)
  async logout(@Body() body: RefreshBody) {
    return this.auth.logout(body?.refreshToken ?? '');
  }

  @Post('change-password')
  @UseGuards(AccessTokenGuard)
  @HttpCode(200)
  async changePassword(
    @CurrentAuth() auth: AccessTokenPayload,
    @Body() body: ChangePasswordBody,
  ) {
    return this.auth.changePassword({
      userId: auth.sub,
      businessId: auth.biz,
      sessionId: auth.sid,
      currentPassword: body?.currentPassword ?? '',
      newPassword: body?.newPassword ?? '',
    });
  }

  @Post('pin/login')
  @UseGuards(LoginThrottleGuard)
  @HttpCode(200)
  async pinLogin(@Body() body: PinLoginBody) {
    return this.auth.loginWithPin({
      workspaceSlug: body?.workspaceSlug ?? '',
      email: body?.email ?? '',
      pin: body?.pin ?? '',
    });
  }

  @Post('pin')
  @UseGuards(AccessTokenGuard)
  @HttpCode(200)
  async setPin(
    @CurrentAuth() auth: AccessTokenPayload,
    @Body() body: SetPinBody,
  ) {
    return this.auth.setPin({
      userId: auth.sub,
      businessId: auth.biz,
      currentPassword: body?.currentPassword ?? '',
      pin: body?.pin ?? '',
    });
  }

  @Delete('pin')
  @UseGuards(AccessTokenGuard)
  async clearPin(
    @CurrentAuth() auth: AccessTokenPayload,
    @Body() body: ClearPinBody,
  ) {
    return this.auth.clearPin({
      userId: auth.sub,
      businessId: auth.biz,
      currentPassword: body?.currentPassword ?? '',
    });
  }

  @Get('me')
  async me(@Headers('authorization') authorization?: string) {
    const token = this.extractBearer(authorization);
    return this.auth.me(token);
  }

  @Get('permissions')
  @UseGuards(AccessTokenGuard)
  async myPermissions(@CurrentAuth() auth: AccessTokenPayload) {
    const permissions = await this.permissions.listUserPermissions(
      auth.biz,
      auth.sub,
    );
    return { permissions };
  }

  private extractBearer(authorization?: string): string {
    if (!authorization?.startsWith('Bearer ')) {
      throw new UnauthorizedException('MISSING_ACCESS_TOKEN');
    }
    const token = authorization.slice('Bearer '.length).trim();
    if (!token) {
      throw new UnauthorizedException('MISSING_ACCESS_TOKEN');
    }
    return token;
  }
}
