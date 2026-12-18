import { inject, Injectable } from '@angular/core';
import { AuthClientService } from 'auth-client';

export interface EntitlementSnapshot {
  businessId: string;
  licenseId: string;
  version: number;
  editionCode: string;
  status: string;
  writePolicy: string;
  features: string[];
  limits: Record<string, number | null>;
  computedAt: string;
  warnings: string[];
}

@Injectable({ providedIn: 'root' })
export class LicensingApiService {
  private readonly auth = inject(AuthClientService);
  private readonly apiBaseUrl = '/api';

  async current(): Promise<EntitlementSnapshot> {
    const response = await this.auth.apiFetch(
      this.apiBaseUrl,
      '/licensing/entitlements',
    );
    if (!response.ok) {
      throw new Error(`HTTP_${response.status}`);
    }
    return (await response.json()) as EntitlementSnapshot;
  }
}
