import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthClientService } from 'auth-client';
import { I18nService } from 'ui';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthClientService);
  private readonly router = inject(Router);
  private readonly apiBaseUrl = '/api';

  protected workspaceSlug = 'demo';
  protected email = 'owner@demo.local';
  protected password = '';
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async submit(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);

    try {
      await this.auth.login(this.apiBaseUrl, {
        workspaceSlug: this.workspaceSlug,
        email: this.email,
        password: this.password,
      });
      this.password = '';
      await this.router.navigateByUrl('/admin/users');
    } catch (error) {
      this.error.set(
        error instanceof Error ? error.message : this.i18n.t('auth.failed'),
      );
    } finally {
      this.loading.set(false);
    }
  }
}
