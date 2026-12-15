export type Locale = 'fr' | 'ar';
export type Direction = 'ltr' | 'rtl';

export const DEFAULT_LOCALE: Locale = 'fr';

export const LOCALES = [
  { code: 'fr', labelKey: 'app.locale.fr', direction: 'ltr' },
  { code: 'ar', labelKey: 'app.locale.ar', direction: 'rtl' },
] as const satisfies ReadonlyArray<{
  code: Locale;
  labelKey: TranslationKey;
  direction: Direction;
}>;

const fr = {
  'app.brand': 'POS Platform',
  'app.backOffice': 'Back Office',
  'app.posTerminal': 'Caisse',
  'app.kitchenDisplay': 'Cuisine',
  'app.language': 'Langue',
  'app.locale.fr': 'Français',
  'app.locale.ar': 'العربية',
  'app.offlineReady': 'Fonctionne hors ligne',
  'app.shellHint':
    'Squelette de la phase 2. Les écrans métier arrivent avec les phases suivantes.',
  'app.currency': 'MAD',
} as const;

export type TranslationKey = keyof typeof fr;

const ar: Record<TranslationKey, string> = {
  'app.brand': 'منصة نقاط البيع',
  'app.backOffice': 'لوحة الإدارة',
  'app.posTerminal': 'نقطة البيع',
  'app.kitchenDisplay': 'شاشة المطبخ',
  'app.language': 'اللغة',
  'app.locale.fr': 'الفرنسية',
  'app.locale.ar': 'العربية',
  'app.offlineReady': 'يعمل دون اتصال',
  'app.shellHint':
    'هيكل المرحلة الثانية. ستأتي شاشات الأعمال في المراحل القادمة.',
  'app.currency': 'درهم',
};

export const TRANSLATIONS: Record<Locale, Record<TranslationKey, string>> = {
  fr,
  ar,
};

export function isLocale(value: unknown): value is Locale {
  return value === 'fr' || value === 'ar';
}

export function directionFor(locale: Locale): Direction {
  return locale === 'ar' ? 'rtl' : 'ltr';
}

export function translate(
  locale: Locale,
  key: TranslationKey,
  params?: Record<string, string | number>,
): string {
  const template =
    TRANSLATIONS[locale][key] ?? TRANSLATIONS[DEFAULT_LOCALE][key] ?? key;

  if (!params) {
    return template;
  }

  return template.replace(/\{(\w+)\}/g, (_match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name)
      ? String(params[name])
      : `{${name}}`,
  );
}
