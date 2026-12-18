import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { I18nService } from 'ui';
import {
  AdminApiService,
  type AdminRole,
  type AdminUser,
} from './admin-api.service';

@Component({
  selector: 'app-admin-users',
  imports: [FormsModule],
  templateUrl: './admin-users.html',
  styleUrl: './admin-users.scss',
})
export class AdminUsers implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly api = inject(AdminApiService);

  protected readonly users = signal<AdminUser[]>([]);
  protected readonly roles = signal<AdminRole[]>([]);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected email = '';
  protected displayName = '';
  protected password = '';
  protected roleId = '';
  protected readonly roleSelection: Record<string, string> = {};

  ngOnInit(): void {
    void this.load();
  }

  protected async create(form: NgForm): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.api.createUser({
        email: this.email,
        displayName: this.displayName,
        password: this.password,
        roleId: this.roleId || undefined,
      });
      form.resetForm();
      this.roleId = '';
      await this.load();
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async toggleStatus(user: AdminUser): Promise<void> {
    await this.run(async () => {
      await this.api.setUserStatus(
        user.id,
        user.status === 'active' ? 'suspended' : 'active',
      );
    });
  }

  protected async assignRole(user: AdminUser): Promise<void> {
    const roleId = this.roleSelection[user.id];
    if (!roleId) return;
    await this.run(async () => {
      await this.api.assignRole(user.id, roleId);
    });
  }

  protected async removeRole(
    user: AdminUser,
    assignmentId: string,
  ): Promise<void> {
    await this.run(async () => {
      await this.api.removeRole(user.id, assignmentId);
    });
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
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
      const [users, roles] = await Promise.all([
        this.api.listUsers(),
        this.api.listRoles(),
      ]);
      this.users.set(users);
      this.roles.set(roles);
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
