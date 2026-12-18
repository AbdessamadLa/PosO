import { Component, inject } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { AuthClientService } from 'auth-client';
import { I18nService, LanguageSwitcher, type TranslationKey } from 'ui';

@Component({
  imports: [RouterModule, LanguageSwitcher],
  selector: 'app-root',
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly i18n = inject(I18nService);
  protected readonly auth = inject(AuthClientService);
  private readonly router = inject(Router);
  protected readonly titleKey: TranslationKey = 'app.backOffice';

  constructor() {
    void this.auth.restore('/api');
  }

  protected async signOut(): Promise<void> {
    try {
      await this.auth.logout('/api');
    } finally {
      await this.router.navigateByUrl('/login');
    }
  }
}
