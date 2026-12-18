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
  pinLogin: async () => ({
    accessToken: 'a',
    refreshToken: 'r',
    expiresInSeconds: 900,
    user: {
      id: 'u1',
      businessId: 'b1',
      email: 'cashier@demo.local',
      displayName: 'Cashier',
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

  it('switches to PIN login mode', async () => {
    const fixture = TestBed.createComponent(Login);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    const pinButton = Array.from(compiled.querySelectorAll('button')).find(
      (button) =>
        button.getAttribute('aria-pressed') !== null &&
        button.textContent?.trim() === 'PIN',
    );
    pinButton?.click();
    await fixture.whenStable();
    expect(compiled.querySelector('input[name="pin"]')).toBeTruthy();
    expect(compiled.querySelector('input[name="password"]')).toBeNull();
  });
});
