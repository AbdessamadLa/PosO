import { TestBed } from '@angular/core/testing';
import { AdminApiService } from './admin-api.service';
import { AdminRoles } from './admin-roles';

const api = {
  listRoles: async () => [
    {
      id: 'role-1',
      code: 'cashier',
      name: 'Cashier',
      isSystem: false,
      permissions: ['orders.read'],
    },
    {
      id: 'owner',
      code: 'owner',
      name: 'Owner',
      isSystem: true,
      permissions: ['users.manage'],
    },
  ],
  permissionCatalog: async () => ['orders.read', 'users.manage'],
  createRole: async () => ({
    id: 'role-2',
    code: 'barista',
    name: 'Barista',
    isSystem: false,
    permissions: [],
  }),
  setRolePermissions: async () => undefined,
};

describe('AdminRoles', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminRoles],
      providers: [{ provide: AdminApiService, useValue: api }],
    }).compileComponents();
  });

  it('renders roles with the assignable permission catalog', async () => {
    const fixture = TestBed.createComponent(AdminRoles);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Cashier');
    expect(compiled.textContent).toContain('Consulter les commandes');
    expect(compiled.textContent).toContain('Système');
  });
});
