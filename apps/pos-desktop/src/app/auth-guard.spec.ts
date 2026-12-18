import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthClientService } from 'auth-client';
import { signal } from '@angular/core';
import { posAuthGuard } from './auth-guard';

describe('posAuthGuard', () => {
  it('redirects unauthenticated users to login', async () => {
    const auth = { session: signal(null) };
    await TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthClientService, useValue: auth },
      ],
    }).compileComponents();

    const result = TestBed.runInInjectionContext(() =>
      posAuthGuard({} as never, {} as never),
    );
    const router = TestBed.inject(Router);
    expect(result).toEqual(router.createUrlTree(['/login']));
  });
});
