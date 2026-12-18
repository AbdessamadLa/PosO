import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthClientService } from 'auth-client';
import { Login } from './login';

const auth = {
  login: async () => ({
    accessToken: 'a',
    refreshToken: 'r',
    expiresInSeconds: 900,
    user: {
      id: 'u1',
      businessId: 'b1',
      email: 'owner@demo.local',
      displayName: 'Owner',
      status: 'active',
    },
    workspace: { id: 'b1', slug: 'demo', name: 'Demo' },
  }),
};

describe('POS Login', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideRouter([]),
        { provide: AuthClientService, useValue: auth },
      ],
    }).compileComponents();
  });

  it('renders the workspace/email/password form', async () => {
    const fixture = TestBed.createComponent(Login);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('input[name="workspaceSlug"]')).toBeTruthy();
    expect(compiled.querySelector('input[name="email"]')).toBeTruthy();
    expect(compiled.querySelector('input[name="password"]')).toBeTruthy();
  });
});
