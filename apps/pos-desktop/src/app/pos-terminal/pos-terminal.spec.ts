import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthClientService } from 'auth-client';
import { PosTerminal } from './pos-terminal';

function json(data: unknown): Response {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

const apiFetch = vi.fn(async (_base: string, path: string) => {
  if (path === '/auth/permissions') {
    return json({ permissions: ['products.read', 'orders.create'] });
  }
  if (path === '/products') {
    return json({
      items: [
        {
          id: 'product-1',
          sku: 'COFFEE-01',
          name: 'Café Noir',
          priceCents: 1200,
          taxRateBps: 2000,
          currencyCode: 'MAD',
          isActive: true,
        },
      ],
      total: 1,
    });
  }
  if (path === '/orders') {
    return json({ id: 'order-1', totalCents: 1200 });
  }
  if (path === '/orders/order-1/checkout') {
    return json({ id: 'sale-1', saleNumber: 'SL-TEST-1', totalCents: 1200 });
  }
  return json({});
});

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
  apiFetch,
  setPin: async () => undefined,
  clearPin: async () => undefined,
};

describe('PosTerminal', () => {
  beforeEach(async () => {
    apiFetch.mockClear();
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

  it('adds a product and completes a cash sale', async () => {
    const fixture = TestBed.createComponent(PosTerminal);
    await fixture.whenStable();
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    const productButton = Array.from(compiled.querySelectorAll('button')).find(
      (button) => button.textContent?.includes('Café Noir'),
    );

    productButton?.click();
    await fixture.whenStable();
    const checkoutButton = Array.from(compiled.querySelectorAll('button')).find(
      (button) => button.textContent?.includes('Encaisser'),
    );
    checkoutButton?.click();
    await fixture.whenStable();
    await fixture.whenStable();

    expect(apiFetch).toHaveBeenCalledWith(
      '/api',
      '/orders',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(apiFetch).toHaveBeenCalledWith(
      '/api',
      '/orders/order-1/checkout',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(compiled.textContent).toContain('SL-TEST-1');
  });
});
