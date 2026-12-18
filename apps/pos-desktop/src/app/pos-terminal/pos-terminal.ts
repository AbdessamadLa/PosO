import { Component, inject, signal } from '@angular/core';
import { AuthClientService } from 'auth-client';
import { I18nService } from 'ui';

@Component({
  selector: 'pos-terminal',
  templateUrl: './pos-terminal.html',
  styleUrl: './pos-terminal.scss',
})
export class PosTerminal {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthClientService);

  protected readonly permissions = signal<string[]>([]);

  constructor() {
    void this.loadPermissions();
  }

  protected can(permission: string): boolean {
    return this.permissions().includes(permission);
  }

  protected workspaceName(): string {
    return this.auth.session()?.workspace.name ?? '';
  }

  protected displayName(): string {
    return this.auth.session()?.user.displayName ?? '';
  }

  private async loadPermissions(): Promise<void> {
    const session = this.auth.session();
    if (!session) return;
    try {
      const response = await this.auth.apiFetch('/api', '/auth/permissions');
      if (!response.ok) return;
      const body = (await response.json()) as { permissions: string[] };
      this.permissions.set(body.permissions ?? []);
    } catch {
      // Offline POS: keep the terminal usable with cached session context.
    }
  }
}
