import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { I18nService, type TranslationKey } from 'ui';
import { AdminApiService, type AdminRole } from './admin-api.service';

@Component({
  selector: 'app-admin-roles',
  imports: [FormsModule],
  templateUrl: './admin-roles.html',
  styleUrl: './admin-roles.scss',
})
export class AdminRoles implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly api = inject(AdminApiService);

  protected readonly roles = signal<AdminRole[]>([]);
  protected readonly catalog = signal<string[]>([]);
  protected readonly selections = signal<Record<string, string[]>>({});
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly savedRoleId = signal<string | null>(null);

  protected code = '';
  protected name = '';

  ngOnInit(): void {
    void this.load();
  }

  protected permissionLabel(key: string): string {
    return this.i18n.t(`admin.permission.${key}` as TranslationKey);
  }

  protected isSelected(roleId: string, key: string): boolean {
    return this.selections()[roleId]?.includes(key) ?? false;
  }

  protected togglePermission(roleId: string, key: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.selections.update((current) => {
      const selected = current[roleId] ?? [];
      return {
        ...current,
        [roleId]: checked
          ? [...selected, key]
          : selected.filter((entry) => entry !== key),
      };
    });
  }

  protected async create(form: NgForm): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.api.createRole({ code: this.code, name: this.name });
      form.resetForm();
      await this.load();
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async savePermissions(role: AdminRole): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    this.savedRoleId.set(null);
    try {
      await this.api.setRolePermissions(
        role.id,
        this.selections()[role.id] ?? [],
      );
      this.savedRoleId.set(role.id);
      await this.load();
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.busy.set(false);
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      const [roles, catalog] = await Promise.all([
        this.api.listRoles(),
        this.api.permissionCatalog(),
      ]);
      this.roles.set(roles);
      this.catalog.set(catalog);
      this.selections.set(
        Object.fromEntries(
          roles.map((role) => [role.id, [...role.permissions]]),
        ),
      );
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.loading.set(false);
    }
  }

  private message(error: unknown): string {
    return error instanceof Error ? error.message : this.i18n.t('auth.failed');
  }
}
