class WaiterL10n {
  const WaiterL10n(this.locale);

  final String locale;
  bool get isArabic => locale == 'ar';

  String get title => isArabic ? 'طلبات النادل' : 'Waiter orders';
  String get subtitle => isArabic
      ? 'إثبات محلي للقناة الأصلية دون سحابة'
      : 'Local-first S-08 platform-channel spike';
  String get menuTitle => isArabic ? 'القائمة' : 'Menu';
  String get deviceTitle => isArabic ? 'الجهاز' : 'Device bridge';
  String get languageButton => isArabic ? 'Français' : 'العربية';
  String get probeButton => isArabic ? 'فحص الجهاز' : 'Probe device';
  String get testButton => isArabic ? 'اختبار محاكى' : 'Mock device test';
  String get probing => isArabic ? 'جارٍ الفحص…' : 'Probing…';
  String get testing => isArabic ? 'جارٍ الاختبار…' : 'Testing…';
  String get noHardwareClaim => isArabic
      ? 'لا يدعي هذا الاختبار التوافق مع طابعات أو ماسحات حقيقية.'
      : 'No printer or scanner compatibility claim is made by this test.';
  String get mockOnly => isArabic ? 'محاكاة فقط' : 'Mock only';

  String itemPrice(int cents) => isArabic
      ? '${(cents / 100).toStringAsFixed(2)} درهم'
      : '${(cents / 100).toStringAsFixed(2)} MAD';

  String probeResult(String model, bool usbHost, bool nfc) => isArabic
      ? 'الطراز: $model · USB: ${_yesNo(usbHost)} · NFC: ${_yesNo(nfc)}'
      : 'Model: $model · USB: ${_yesNo(usbHost)} · NFC: ${_yesNo(nfc)}';

  String testResult(String jobId, String status) => isArabic
      ? 'وظيفة $jobId · الحالة: $status'
      : 'Job $jobId · status: $status';

  String _yesNo(bool value) =>
      isArabic ? (value ? 'نعم' : 'لا') : (value ? 'yes' : 'no');
}
