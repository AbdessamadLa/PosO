import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { I18nService } from 'ui';
import {
  AdminApiService,
  type AdminAuditLog,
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

  protected readonly total = signal(0);
  protected readonly page = signal(0);
  protected readonly pageSize = 20;
  protected search = '';

  protected email = '';
  protected displayName = '';
  protected password = '';
  protected roleId = '';
  protected readonly roleSelection: Record<string, string> = {};

  protected editUserId: string | null = null;
  protected editEmail = '';
  protected editDisplayName = '';

  protected resetUserId: string | null = null;
  protected resetEmail = '';
  protected resetPassword = '';

  protected readonly auditUser = signal<AdminUser | null>(null);
  protected readonly auditLogs = signal<AdminAuditLog[]>([]);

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

  protected applySearch(): void {
    this.page.set(0);
    void this.load();
  }

  protected changePage(delta: number): void {
    const next = this.page() + delta;
    if (next < 0) return;
    if (next * this.pageSize >= this.total() && delta > 0) return;
    this.page.set(next);
    void this.load();
  }

  protected startEdit(user: AdminUser): void {
    this.editUserId = user.id;
    this.editEmail = user.email;
    this.editDisplayName = user.displayName;
    this.error.set(null);
  }

  protected cancelEdit(): void {
    this.editUserId = null;
  }

  protected async saveEdit(): Promise<void> {
    const userId = this.editUserId;
    if (!userId) return;
    await this.run(async () => {
      await this.api.updateUser(userId, {
        email: this.editEmail,
        displayName: this.editDisplayName,
      });
      this.editUserId = null;
    });
  }

  protected startReset(user: AdminUser): void {
    this.resetUserId = user.id;
    this.resetEmail = user.email;
    this.resetPassword = '';
    this.error.set(null);
  }

  protected cancelReset(): void {
    this.resetUserId = null;
  }

  protected async submitReset(): Promise<void> {
    const userId = this.resetUserId;
    if (!userId || this.resetPassword.length < 10) return;
    await this.run(async () => {
      await this.api.resetUserPassword(userId, this.resetPassword);
      this.resetUserId = null;
    });
  }

  protected async showAudit(user: AdminUser): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const [logs] = await Promise.all([
        this.api.listAuditLogs({
          entityType: 'user',
          entityId: user.id,
          take: 20,
        }),
      ]);
      this.auditUser.set(user);
      this.auditLogs.set(logs);
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected closeAudit(): void {
    this.auditUser.set(null);
    this.auditLogs.set([]);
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
      const [page, roles] = await Promise.all([
        this.api.listUsers({
          search: this.search,
          skip: this.page() * this.pageSize,
          take: this.pageSize,
        }),
        this.api.listRoles(),
      ]);
      this.users.set(page.items);
      this.total.set(page.total);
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
