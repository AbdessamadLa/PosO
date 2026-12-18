import { Component, inject, OnInit, signal } from '@angular/core';
import { I18nService } from 'ui';
import {
  LicensingApiService,
  type EntitlementSnapshot,
} from './licensing-api.service';

@Component({
  selector: 'app-licensing-status',
  templateUrl: './licensing-status.html',
  styleUrl: './licensing-status.scss',
})
export class LicensingStatus implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly api = inject(LicensingApiService);

  protected readonly entitlement = signal<EntitlementSnapshot | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  protected limitEntries(): Array<{ key: string; value: number | null }> {
    const limits = this.entitlement()?.limits;
    return limits
      ? Object.entries(limits).map(([key, value]) => ({ key, value }))
      : [];
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.entitlement.set(await this.api.current());
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'HTTP_ERROR');
    } finally {
      this.loading.set(false);
    }
  }
}
