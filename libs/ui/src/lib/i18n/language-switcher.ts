import { Component, inject } from '@angular/core';
import { I18nService } from './i18n.service';
import type { Locale } from './translations';

@Component({
  selector: 'pos-language-switcher',
  template: `
    <div
      class="pos-lang"
      role="group"
      [attr.aria-label]="i18n.t('app.language')"
    >
      @for (entry of i18n.locales; track entry.code) {
        <button
          type="button"
          class="pos-lang__button"
          [class.is-active]="i18n.locale() === entry.code"
          [attr.aria-pressed]="i18n.locale() === entry.code"
          (click)="select(entry.code)"
        >
          {{ i18n.t(entry.labelKey) }}
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: inline-flex;
    }

    .pos-lang {
      display: inline-flex;
      gap: 2px;
      padding: 2px;
      border: 1px solid var(--pos-color-border-on-brand, rgb(255 255 255 / 35%));
      border-radius: var(--pos-radius-full, 999px);
    }

    .pos-lang__button {
      min-height: 32px;
      padding: 0 var(--pos-space-3, 0.75rem);
      border: 0;
      border-radius: var(--pos-radius-full, 999px);
      color: inherit;
      background: transparent;
      font: inherit;
      font-size: var(--pos-font-size-sm, 0.875rem);
      cursor: pointer;
    }

    .pos-lang__button:hover {
      background: rgb(255 255 255 / 12%);
    }

    .pos-lang__button.is-active {
      color: var(--pos-color-brand-900, #134e4a);
      background: var(--pos-color-brand-100, #cffaf0);
    }

    .pos-lang__button:focus-visible {
      outline: 2px solid var(--pos-color-focus, #f59e0b);
      outline-offset: 2px;
    }
  `,
})
export class LanguageSwitcher {
  readonly i18n = inject(I18nService);

  select(locale: Locale): void {
    this.i18n.setLocale(locale);
  }
}
