import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AccessTokenGuard } from './access-token.guard';
import { AuthorizationController } from './authorization.controller';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { LoginThrottleGuard } from './login-throttle.guard';
import { LoginThrottleService } from './login-throttle.service';
import { PasswordService } from './password.service';
import { PermissionsGuard } from './permissions.guard';
import { PermissionsService } from './permissions.service';
import { PinService } from './pin.service';
import { TokenService } from './token.service';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_ACCESS_SECRET || 'dev-only-change-me',
      signOptions: { expiresIn: '15m' },
    }),
  ],
  controllers: [AuthController, AuthorizationController],
  providers: [
    AuthService,
    PasswordService,
    PinService,
    LoginThrottleService,
    LoginThrottleGuard,
    TokenService,
    AccessTokenGuard,
    PermissionsGuard,
    PermissionsService,
  ],
  exports: [
    AuthService,
    PasswordService,
    PinService,
    TokenService,
    AccessTokenGuard,
    PermissionsGuard,
    PermissionsService,
  ],
})
export class AuthModule {}
