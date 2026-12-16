import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AccessTokenGuard } from './access-token.guard';
import { AuthorizationController } from './authorization.controller';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PasswordService } from './password.service';
import { PermissionsGuard } from './permissions.guard';
import { PermissionsService } from './permissions.service';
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
    TokenService,
    AccessTokenGuard,
    PermissionsGuard,
    PermissionsService,
  ],
  exports: [
    AuthService,
    PasswordService,
    TokenService,
    AccessTokenGuard,
    PermissionsGuard,
    PermissionsService,
  ],
})
export class AuthModule {}
