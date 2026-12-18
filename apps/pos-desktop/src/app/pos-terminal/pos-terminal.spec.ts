import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthClientService } from 'auth-client';
import { PosTerminal } from './pos-terminal';

const auth = {
  session: signal({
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
    workspace: { id: 'b1', slug: 'demo', name: 'Demo Cafe' },
  }),
  apiFetch: async () =>
    new Response(JSON.stringify({ permissions: ['orders.create'] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  setPin: async () => undefined,
  clearPin: async () => undefined,
};

describe('PosTerminal', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PosTerminal],
      providers: [{ provide: AuthClientService, useValue: auth }],
    }).compileComponents();
  });

  it('shows tenant context and backend permissions', async () => {
    const fixture = TestBed.createComponent(PosTerminal);
    await fixture.whenStable();
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Demo Cafe');
    expect(compiled.textContent).toContain('Owner');
    expect(compiled.textContent).toContain('orders.create');
  });

  it('opens the PIN setup panel', async () => {
    const fixture = TestBed.createComponent(PosTerminal);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    const setupButton = Array.from(compiled.querySelectorAll('button')).find(
      (button) => button.textContent?.includes('Configurer le PIN'),
    );
    setupButton?.click();
    await fixture.whenStable();
    expect(compiled.querySelector('input[name="newPin"]')).toBeTruthy();
  });
});
