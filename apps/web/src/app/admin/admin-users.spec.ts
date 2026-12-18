import { TestBed } from '@angular/core/testing';
import {
  AdminApiService,
  type AdminAuditLog,
  type AdminUser,
  type AdminUserPage,
} from './admin-api.service';
import { AdminUsers } from './admin-users';

const user: AdminUser = {
  id: 'user-1',
  email: 'cashier@demo.local',
  displayName: 'Cashier',
  status: 'active',
  lastLoginAt: null,
  createdAt: '2026-12-16T00:00:00.000Z',
  roles: [
    {
      assignmentId: 'assignment-1',
      id: 'role-1',
      code: 'cashier',
      name: 'Cashier',
      branchId: null,
    },
  ],
};

const page: AdminUserPage = { items: [user], total: 1, skip: 0, take: 20 };

const audit: AdminAuditLog[] = [
  {
    id: 'audit-1',
    action: 'user.created',
    entityType: 'user',
    entityId: user.id,
    actorUserId: 'owner-1',
    before: null,
    after: { email: user.email },
    createdAt: '2026-12-16T00:00:00.000Z',
  },
];

const api = {
  listUsers: async () => page,
  listRoles: async () => [
    {
      id: 'role-1',
      code: 'cashier',
      name: 'Cashier',
      isSystem: false,
      permissions: ['orders.read'],
    },
  ],
  createUser: async () => user,
  updateUser: async () => user,
  resetUserPassword: async () => undefined,
  listAuditLogs: async () => audit,
  setUserStatus: async () => undefined,
  assignRole: async () => undefined,
  removeRole: async () => undefined,
};

describe('AdminUsers', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminUsers],
      providers: [{ provide: AdminApiService, useValue: api }],
    }).compileComponents();
  });

  it('renders tenant users from the admin API', async () => {
    const fixture = TestBed.createComponent(AdminUsers);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('cashier@demo.local');
    expect(compiled.textContent).toContain('Cashier');
  });
});
