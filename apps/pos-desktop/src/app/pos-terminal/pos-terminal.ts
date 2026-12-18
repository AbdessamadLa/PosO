import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthClientService } from 'auth-client';
import { I18nService } from 'ui';

@Component({
  selector: 'pos-terminal',
  imports: [FormsModule],
  templateUrl: './pos-terminal.html',
  styleUrl: './pos-terminal.scss',
})
export class PosTerminal {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthClientService);

  protected readonly permissions = signal<string[]>([]);
  protected readonly showPinSetup = signal(false);
  protected readonly pinBusy = signal(false);
  protected readonly pinError = signal<string | null>(null);
  protected currentPassword = '';
  protected newPin = '';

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

  protected togglePinSetup(): void {
    this.showPinSetup.update((value) => !value);
    this.pinError.set(null);
    this.currentPassword = '';
    this.newPin = '';
  }

  protected async savePin(): Promise<void> {
    await this.runPinAction(async () => {
      await this.auth.setPin('/api', {
        currentPassword: this.currentPassword,
        pin: this.newPin,
      });
      this.showPinSetup.set(false);
      this.currentPassword = '';
      this.newPin = '';
    });
  }

  protected async removePin(): Promise<void> {
    await this.runPinAction(async () => {
      await this.auth.clearPin('/api', this.currentPassword);
      this.showPinSetup.set(false);
      this.currentPassword = '';
      this.newPin = '';
    });
  }

  private async runPinAction(action: () => Promise<void>): Promise<void> {
    this.pinBusy.set(true);
    this.pinError.set(null);
    try {
      await action();
    } catch (error) {
      this.pinError.set(
        error instanceof Error ? error.message : this.i18n.t('auth.failed'),
      );
    } finally {
      this.pinBusy.set(false);
    }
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
