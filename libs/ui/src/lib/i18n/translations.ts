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
  'pos.loginHint':
    'Connectez-vous avec le compte de la caisse pour ouvrir le terminal.',
  'pos.permissionsHint':
    'Les permissions affichées proviennent du backend et sont appliquées côté serveur.',
  'pos.pin': 'PIN',
  'pos.switchUser': 'Changer de caissier',
  'pos.setPin': 'Configurer le PIN',
  'pos.clearPin': 'Supprimer le PIN',
  'pos.newPin': 'Nouveau PIN',
  'pos.quickSale': 'Vente rapide',
  'pos.quickSaleHint':
    'Ajoutez des produits au panier, puis encaissez. Les prix et la TVA sont calculés par le serveur.',
  'pos.availableProducts': 'Produits disponibles',
  'pos.cart': 'Panier',
  'pos.add': 'Ajouter',
  'pos.remove': 'Retirer',
  'pos.checkout': 'Encaisser',
  'pos.checkoutBusy': 'Encaissement...',
  'pos.total': 'Total TTC',
  'pos.paymentMethod': 'Moyen de paiement',
  'pos.cash': 'Espèces',
  'pos.card': 'Carte',
  'pos.emptyCart': 'Panier vide',
  'pos.saleComplete': 'Vente enregistrée',
  'pos.loadingProducts': 'Chargement des produits...',
  'admin.users': 'Utilisateurs',
  'admin.roles': 'Rôles',
  'admin.usersHint':
    'Créez les comptes de l’équipe et attribuez leurs rôles. Les modifications sont journalisées.',
  'admin.rolesHint':
    'Les rôles système ne peuvent pas être modifiés. Les permissions sont appliquées par le backend.',
  'admin.createUser': 'Créer un utilisateur',
  'admin.createRole': 'Créer un rôle',
  'admin.displayName': 'Nom affiché',
  'admin.role': 'Rôle',
  'admin.status': 'Statut',
  'admin.actions': 'Actions',
  'admin.activate': 'Activer',
  'admin.suspend': 'Suspendre',
  'admin.assignRole': 'Attribuer',
  'admin.removeRole': 'Retirer',
  'admin.noRoles': 'Aucun rôle',
  'admin.loading': 'Chargement...',
  'admin.saving': 'Enregistrement...',
  'admin.savePermissions': 'Enregistrer les permissions',
  'admin.saved': 'Enregistré',
  'admin.code': 'Code',
  'admin.name': 'Nom',
  'admin.systemRole': 'Système',
  'admin.permissions': 'Permissions',
  'admin.editUser': 'Modifier',
  'admin.edit': 'Enregistrer',
  'admin.cancel': 'Annuler',
  'admin.resetPassword': 'Réinitialiser le mot de passe',
  'admin.newPassword': 'Nouveau mot de passe',
  'admin.audit': 'Journal',
  'admin.search': 'Rechercher',
  'admin.previous': 'Précédent',
  'admin.next': 'Suivant',
  'admin.page': 'Page',
  'admin.permission.orders.read': 'Consulter les commandes',
  'admin.permission.orders.create': 'Créer des commandes',
  'admin.permission.orders.refund': 'Rembourser',
  'admin.permission.products.read': 'Consulter les produits',
  'admin.permission.products.manage': 'Gérer les produits',
  'admin.permission.users.manage': 'Gérer les utilisateurs',
  'admin.permission.settings.manage': 'Gérer les paramètres',
  'catalog.products': 'Produits',
  'catalog.productsHint':
    'Créez le catalogue de l’établissement. Les prix sont en dirhams marocains et la TVA est appliquée par le backend.',
  'catalog.createProduct': 'Créer un produit',
  'catalog.sku': 'Référence',
  'catalog.name': 'Nom',
  'catalog.description': 'Description',
  'catalog.price': 'Prix (MAD)',
  'catalog.tax': 'TVA',
  'catalog.unit': 'Unité',
  'catalog.trackInventory': 'Suivre le stock',
  'catalog.includeInactive': 'Inclure les produits désactivés',
  'catalog.active': 'Actif',
  'catalog.inactive': 'Inactif',
  'catalog.activate': 'Activer',
  'catalog.deactivate': 'Désactiver',
  'catalog.noProducts': 'Aucun produit',
  'licensing.title': 'Licence et édition',
  'licensing.hint':
    'Les droits affichés sont calculés et appliqués par le serveur. Le mode restreint autorise seulement l’export et la sortie des données.',
  'licensing.status': 'Statut',
  'licensing.edition': 'Édition',
  'licensing.version': 'Version',
  'licensing.writePolicy': 'Politique d’écriture',
  'licensing.features': 'Fonctionnalités',
  'licensing.limits': 'Limites',
  'licensing.warnings': 'Avertissements',
  'licensing.none': 'Aucune fonctionnalité',
  'licensing.unlimited': 'illimitée',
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
  'pos.loginHint': 'سجّل الدخول بحساب نقطة البيع لفتح الطرفية.',
  'pos.permissionsHint':
    'تأتي الصلاحيات المعروضة من الخادم ويتم تطبيقها على الخادم.',
  'pos.pin': 'PIN',
  'pos.switchUser': 'تبديل الكاشير',
  'pos.setPin': 'إعداد PIN',
  'pos.clearPin': 'إزالة PIN',
  'pos.newPin': 'PIN الجديد',
  'pos.quickSale': 'بيع سريع',
  'pos.quickSaleHint':
    'أضف المنتجات إلى السلة ثم استلم الدفع. الأسعار والضريبة يحسبها الخادم.',
  'pos.availableProducts': 'المنتجات المتاحة',
  'pos.cart': 'السلة',
  'pos.add': 'إضافة',
  'pos.remove': 'إزالة',
  'pos.checkout': 'استلام الدفع',
  'pos.checkoutBusy': 'جاري الدفع...',
  'pos.total': 'الإجمالي شامل الضريبة',
  'pos.paymentMethod': 'وسيلة الدفع',
  'pos.cash': 'نقد',
  'pos.card': 'بطاقة',
  'pos.emptyCart': 'السلة فارغة',
  'pos.saleComplete': 'تم تسجيل البيع',
  'pos.loadingProducts': 'جاري تحميل المنتجات...',
  'admin.users': 'المستخدمون',
  'admin.roles': 'الأدوار',
  'admin.usersHint':
    'أنشئ حسابات الفريق وخصص الأدوار. تُسجل جميع التغييرات في سجل التدقيق.',
  'admin.rolesHint':
    'لا يمكن تعديل أدوار النظام. الصلاحيات تُطبق بواسطة الخادم.',
  'admin.createUser': 'إنشاء مستخدم',
  'admin.createRole': 'إنشاء دور',
  'admin.displayName': 'الاسم المعروض',
  'admin.role': 'الدور',
  'admin.status': 'الحالة',
  'admin.actions': 'الإجراءات',
  'admin.activate': 'تفعيل',
  'admin.suspend': 'تعليق',
  'admin.assignRole': 'تعيين',
  'admin.removeRole': 'إزالة',
  'admin.noRoles': 'لا توجد أدوار',
  'admin.loading': 'جار التحميل...',
  'admin.saving': 'جار الحفظ...',
  'admin.savePermissions': 'حفظ الصلاحيات',
  'admin.saved': 'تم الحفظ',
  'admin.code': 'الرمز',
  'admin.name': 'الاسم',
  'admin.systemRole': 'نظام',
  'admin.permissions': 'الصلاحيات',
  'admin.editUser': 'تعديل المستخدم',
  'admin.edit': 'حفظ',
  'admin.cancel': 'إلغاء',
  'admin.resetPassword': 'إعادة تعيين كلمة المرور',
  'admin.newPassword': 'كلمة المرور الجديدة',
  'admin.audit': 'السجل',
  'admin.search': 'بحث',
  'admin.previous': 'السابق',
  'admin.next': 'التالي',
  'admin.page': 'صفحة',
  'admin.permission.orders.read': 'عرض الطلبات',
  'admin.permission.orders.create': 'إنشاء الطلبات',
  'admin.permission.orders.refund': 'استرجاع الطلبات',
  'admin.permission.products.read': 'عرض المنتجات',
  'admin.permission.products.manage': 'إدارة المنتجات',
  'admin.permission.users.manage': 'إدارة المستخدمين',
  'admin.permission.settings.manage': 'إدارة الإعدادات',
  'catalog.products': 'المنتجات',
  'catalog.productsHint':
    'أنشئ كتالوج المنشأة. الأسعار بالدرهم المغربي، وتُطبق الضريبة بواسطة الخادم.',
  'catalog.createProduct': 'إنشاء منتج',
  'catalog.sku': 'المرجع',
  'catalog.name': 'الاسم',
  'catalog.description': 'الوصف',
  'catalog.price': 'السعر (درهم)',
  'catalog.tax': 'الضريبة',
  'catalog.unit': 'الوحدة',
  'catalog.trackInventory': 'تتبع المخزون',
  'catalog.includeInactive': 'تضمين المنتجات المعطلة',
  'catalog.active': 'نشط',
  'catalog.inactive': 'معطل',
  'catalog.activate': 'تفعيل',
  'catalog.deactivate': 'تعطيل',
  'catalog.noProducts': 'لا توجد منتجات',
  'licensing.title': 'الترخيص والإصدار',
  'licensing.hint':
    'تحسب الصلاحيات على الخادم وتُطبق هناك. الوضع المقيد يسمح فقط بتصدير البيانات وإخراجها.',
  'licensing.status': 'الحالة',
  'licensing.edition': 'الإصدار',
  'licensing.version': 'الإصدار رقم',
  'licensing.writePolicy': 'سياسة الكتابة',
  'licensing.features': 'الميزات',
  'licensing.limits': 'الحدود',
  'licensing.warnings': 'التحذيرات',
  'licensing.none': 'لا توجد ميزات',
  'licensing.unlimited': 'غير محدود',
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
