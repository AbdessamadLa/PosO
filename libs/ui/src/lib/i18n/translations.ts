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
  'auth.login': 'Connexion',
  'auth.workspace': 'Espace de travail',
  'auth.email': 'E-mail',
  'auth.password': 'Mot de passe',
  'auth.signIn': 'Se connecter',
  'auth.signingIn': 'Connexion...',
  'auth.signedInAs': 'Connecté en tant que',
  'auth.signOut': 'Déconnexion',
  'auth.failed': 'Identifiants invalides',
  'auth.placeholder': 'Authentification Phase 3',
} as const;

export type TranslationKey = keyof typeof fr;

const ar: Record<TranslationKey, string> = {
  'app.brand': 'منصة نقاط البيع',
  'app.backOffice': 'المكتب الخلفي',
  'app.posTerminal': 'نقطة البيع',
  'app.kitchenDisplay': 'شاشة المطبخ',
  'app.language': 'اللغة',
  'app.locale.fr': 'الفرنسية',
  'app.locale.ar': 'العربية',
  'app.offlineReady': 'يعمل دون اتصال',
  'app.shellHint':
    'هيكل المرحلة الثانية. ستصل الشاشات المهنية في المراحل التالية.',
  'app.currency': 'درهم',
  'auth.login': 'تسجيل الدخول',
  'auth.workspace': 'مساحة العمل',
  'auth.email': 'البريد الإلكتروني',
  'auth.password': 'كلمة المرور',
  'auth.signIn': 'دخول',
  'auth.signingIn': 'جاري تسجيل الدخول...',
  'auth.signedInAs': 'مسجل الدخول كـ',
  'auth.signOut': 'تسجيل الخروج',
  'auth.failed': 'بيانات الدخول غير صحيحة',
  'auth.placeholder': 'مصادقة المرحلة الثالثة',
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
