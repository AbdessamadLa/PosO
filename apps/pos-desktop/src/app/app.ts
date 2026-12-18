import { Component, inject } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { AuthClientService } from 'auth-client';
import { I18nService, LanguageSwitcher, type TranslationKey } from 'ui';

@Component({
  imports: [RouterModule, LanguageSwitcher],
  selector: 'pos-root',
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly i18n = inject(I18nService);
  protected readonly auth = inject(AuthClientService);
  protected readonly titleKey: TranslationKey = 'app.posTerminal';
  private readonly router = inject(Router);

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

  protected async switchUser(): Promise<void> {
    const session = this.auth.session();
    const queryParams = session
      ? {
          mode: 'pin',
          workspace: session.workspace.slug,
          email: session.user.email,
        }
      : { mode: 'pin' };
    try {
      await this.auth.logout('/api');
    } finally {
      await this.router.navigate(['/login'], { queryParams });
    }
  }
}
