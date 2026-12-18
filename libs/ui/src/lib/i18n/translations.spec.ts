import { directionFor, isLocale, translate } from './translations';

describe('translations', () => {
  it('recognizes supported locales only', () => {
    expect(isLocale('fr')).toBe(true);
    expect(isLocale('ar')).toBe(true);
    expect(isLocale('en')).toBe(false);
    expect(isLocale(undefined)).toBe(false);
  });

  it('maps Arabic to RTL and French to LTR', () => {
    expect(directionFor('fr')).toBe('ltr');
    expect(directionFor('ar')).toBe('rtl');
  });

  it('translates shell labels', () => {
    expect(translate('fr', 'app.backOffice')).toBe('Back Office');
    expect(translate('ar', 'app.posTerminal')).toBe('نقطة البيع');
    expect(translate('fr', 'app.brand')).toBe('POS Platform');
  });

  it('translates authentication labels', () => {
    expect(translate('fr', 'auth.login')).toBe('Connexion');
    expect(translate('ar', 'auth.signIn')).toBe('دخول');
  });

  it('translates admin labels', () => {
    expect(translate('fr', 'admin.users')).toBe('Utilisateurs');
    expect(translate('ar', 'admin.roles')).toBe('الأدوار');
    expect(translate('fr', 'admin.permission.users.manage')).toBe(
      'Gérer les utilisateurs',
    );
  });
});
