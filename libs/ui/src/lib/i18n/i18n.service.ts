import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import {
  DEFAULT_LOCALE,
  directionFor,
  isLocale,
  LOCALES,
  translate,
  type Locale,
  type TranslationKey,
} from './translations';

const LOCALE_STORAGE_KEY = 'pos.locale';

function readStoredLocale(): Locale {
  try {
    if (typeof localStorage === 'undefined') {
      return DEFAULT_LOCALE;
    }

    const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
    return isLocale(stored) ? stored : DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
}

function persistLocale(locale: Locale): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    }
  } catch {
    // Storage can be disabled (private mode, locked-down kiosk). Language still
    // works for the current session.
  }
}

/**
 * Minimal French/Arabic i18n and RTL primitive for the Phase 2 shells.
 *
 * The service owns the active locale, updates the document `lang`/`dir`
 * attributes, and formats money with the Moroccan locale conventions. A full
 * translation workflow (message extraction, plural rules, per-edition
 * glossaries) is a later phase.
 */
@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly document = inject(DOCUMENT, { optional: true });
  private readonly localeState = signal<Locale>(readStoredLocale());

  readonly locale = this.localeState.asReadonly();
  readonly direction = computed(() => directionFor(this.locale()));
  readonly isRtl = computed(() => this.direction() === 'rtl');
  readonly locales = LOCALES;

  constructor() {
    effect(() => {
      const document = this.document;
      if (!document) {
        return;
      }

      document.documentElement.lang = this.locale();
      document.documentElement.dir = this.direction();
    });
  }

  setLocale(locale: Locale): void {
    if (!isLocale(locale)) {
      return;
    }

    this.localeState.set(locale);
    persistLocale(locale);
  }

  t(key: TranslationKey, params?: Record<string, string | number>): string {
    return translate(this.locale(), key, params);
  }

  formatCurrency(value: number, currency = 'MAD'): string {
    return new Intl.NumberFormat(this.locale() === 'ar' ? 'ar-MA' : 'fr-MA', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  }

  formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
    return new Intl.NumberFormat(
      this.locale() === 'ar' ? 'ar-MA' : 'fr-MA',
      options,
    ).format(value);
  }
}
