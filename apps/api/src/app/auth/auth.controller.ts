import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthService } from './auth.service';

interface LoginBody {
  workspaceSlug?: string;
  email?: string;
  password?: string;
}

interface RefreshBody {
  refreshToken?: string;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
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

  @Get('me')
  async me(@Headers('authorization') authorization?: string) {
    const token = this.extractBearer(authorization);
    return this.auth.me(token);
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
