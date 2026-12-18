import { inject, Injectable } from '@angular/core';
import { AuthClientService } from 'auth-client';

export interface AdminUserRole {
  assignmentId: string;
  id: string;
  code: string;
  name: string;
  branchId: string | null;
}

export interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  status: 'invited' | 'active' | 'suspended';
  lastLoginAt: string | null;
  createdAt: string;
  roles: AdminUserRole[];
}

export interface AdminUserPage {
  items: AdminUser[];
  total: number;
  skip: number;
  take: number;
}

export interface AdminAuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorUserId: string;
  before: unknown;
  after: unknown;
  createdAt: string;
}

export interface ListUsersQuery {
  search?: string;
  skip?: number;
  take?: number;
}

export interface AdminRole {
  id: string;
  code: string;
  name: string;
  isSystem: boolean;
  permissions: string[];
}

export interface CreateUserInput {
  email: string;
  displayName: string;
  password: string;
  roleId?: string;
}

export interface CreateRoleInput {
  code: string;
  name: string;
  permissions?: string[];
}

@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private readonly auth = inject(AuthClientService);
  private readonly apiBaseUrl = '/api';

  async permissionCatalog(): Promise<string[]> {
    const body = await this.request<{ permissions: string[] }>(
      '/admin/permissions/catalog',
    );
    return body.permissions;
  }

  async listUsers(query: ListUsersQuery = {}): Promise<AdminUserPage> {
    const params = new URLSearchParams();
    if (query.search?.trim()) params.set('search', query.search.trim());
    if (query.skip !== undefined) params.set('skip', String(query.skip));
    if (query.take !== undefined) params.set('take', String(query.take));
    const suffix = params.toString();
    return this.request<AdminUserPage>(
      `/admin/users${suffix ? `?${suffix}` : ''}`,
    );
  }

  async createUser(input: CreateUserInput): Promise<AdminUser> {
    return this.request<AdminUser>('/admin/users', {
      method: 'POST',
      ...this.json(input),
    });
  }

  async updateUser(
    userId: string,
    input: { email: string; displayName: string },
  ): Promise<AdminUser> {
    return this.request<AdminUser>(`/admin/users/${userId}`, {
      method: 'PATCH',
      ...this.json(input),
    });
  }

  async resetUserPassword(userId: string, password: string): Promise<void> {
    await this.request(`/admin/users/${userId}/reset-password`, {
      method: 'POST',
      ...this.json({ password }),
    });
  }

  async listAuditLogs(
    input: {
      entityType?: string;
      entityId?: string;
      take?: number;
    } = {},
  ): Promise<AdminAuditLog[]> {
    const params = new URLSearchParams();
    if (input.entityType) params.set('entityType', input.entityType);
    if (input.entityId) params.set('entityId', input.entityId);
    if (input.take !== undefined) params.set('take', String(input.take));
    const suffix = params.toString();
    return this.request<AdminAuditLog[]>(
      `/admin/audit${suffix ? `?${suffix}` : ''}`,
    );
  }

  async setUserStatus(
    userId: string,
    status: 'active' | 'suspended',
  ): Promise<void> {
    await this.request(`/admin/users/${userId}/status`, {
      method: 'PATCH',
      ...this.json({ status }),
    });
  }

  async assignRole(userId: string, roleId: string): Promise<void> {
    await this.request(`/admin/users/${userId}/roles`, {
      method: 'POST',
      ...this.json({ roleId }),
    });
  }

  async removeRole(userId: string, assignmentId: string): Promise<void> {
    await this.request(`/admin/users/${userId}/roles/${assignmentId}`, {
      method: 'DELETE',
    });
  }

  async listRoles(): Promise<AdminRole[]> {
    return this.request<AdminRole[]>('/admin/roles');
  }

  async createRole(input: CreateRoleInput): Promise<AdminRole> {
    return this.request<AdminRole>('/admin/roles', {
      method: 'POST',
      ...this.json(input),
    });
  }

  async setRolePermissions(
    roleId: string,
    permissions: string[],
  ): Promise<void> {
    await this.request(`/admin/roles/${roleId}/permissions`, {
      method: 'PATCH',
      ...this.json({ permissions }),
    });
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await this.auth.apiFetch(this.apiBaseUrl, path, init);
    if (!response.ok) {
      throw await this.errorFrom(response);
    }
    return (await response.json()) as T;
  }

  private json(body: unknown): Pick<RequestInit, 'headers' | 'body'> {
    return {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    };
  }

  private async errorFrom(response: Response): Promise<Error> {
    try {
      const body = (await response.json()) as {
        error?: { message?: string };
        message?: string | string[];
      };
      const message = body.error?.message
        ? body.error.message
        : Array.isArray(body.message)
          ? body.message[0]
          : body.message;
      return new Error(message || `HTTP_${response.status}`);
    } catch {
      return new Error(`HTTP_${response.status}`);
    }
  }
}
