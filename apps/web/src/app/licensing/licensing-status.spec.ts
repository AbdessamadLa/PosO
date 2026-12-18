import { TestBed } from '@angular/core/testing';
import {
  LicensingApiService,
  type EntitlementSnapshot,
} from './licensing-api.service';
import { LicensingStatus } from './licensing-status';

const snapshot: EntitlementSnapshot = {
  businessId: 'business-1',
  licenseId: 'license-1',
  version: 2,
  editionCode: 'coffee-shop',
  status: 'active',
  writePolicy: 'full',
  features: ['pos.access', 'catalog.products'],
  limits: { branches: 1, devices: null },
  computedAt: '2026-12-18T00:00:00.000Z',
  warnings: [],
};

describe('LicensingStatus', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LicensingStatus],
      providers: [
        {
          provide: LicensingApiService,
          useValue: { current: async () => snapshot },
        },
      ],
    }).compileComponents();
  });

  it('renders the resolved entitlement snapshot', async () => {
    const fixture = TestBed.createComponent(LicensingStatus);
    await fixture.whenStable();
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.textContent).toContain('coffee-shop');
    expect(compiled.textContent).toContain('catalog.products');
    expect(compiled.textContent).toContain('branches: 1');
  });
});
