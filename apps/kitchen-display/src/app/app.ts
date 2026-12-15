import { Component, inject } from '@angular/core';
import { RouterModule } from '@angular/router';
import { I18nService, LanguageSwitcher, type TranslationKey } from 'ui';

@Component({
  imports: [RouterModule, LanguageSwitcher],
  selector: 'kds-root',
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly i18n = inject(I18nService);
  protected readonly titleKey: TranslationKey = 'app.kitchenDisplay';
}
