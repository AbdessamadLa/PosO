import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthClientService } from 'auth-client';
import { I18nService } from 'ui';

@Component({
  selector: 'pos-login',
  imports: [FormsModule],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthClientService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly apiBaseUrl = '/api';

  protected readonly mode = signal<'password' | 'pin'>('password');
  protected workspaceSlug = 'demo';
  protected email = 'owner@demo.local';
  protected password = '';
  protected pin = '';
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    const query = this.route.snapshot.queryParamMap;
    if (query.get('mode') === 'pin') this.mode.set('pin');
    const workspace = query.get('workspace');
    const email = query.get('email');
    if (workspace) this.workspaceSlug = workspace;
    if (email) this.email = email;
  }

  protected useMode(mode: 'password' | 'pin'): void {
    this.mode.set(mode);
    this.error.set(null);
    this.password = '';
    this.pin = '';
  }

  protected async submit(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);

    try {
      if (this.mode() === 'pin') {
        await this.auth.pinLogin(this.apiBaseUrl, {
          workspaceSlug: this.workspaceSlug,
          email: this.email,
          pin: this.pin,
        });
      } else {
        await this.auth.login(this.apiBaseUrl, {
          workspaceSlug: this.workspaceSlug,
          email: this.email,
          password: this.password,
        });
      }
      this.password = '';
      this.pin = '';
      await this.router.navigateByUrl('/pos');
    } catch (error) {
      this.error.set(
        error instanceof Error ? error.message : this.i18n.t('auth.failed'),
      );
    } finally {
      this.loading.set(false);
    }
  }
}
