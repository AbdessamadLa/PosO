# Waiter Mobile — S-08 spike

This Flutter app proves that the Android waiter path can be built from this
monorepo and extended with a native method channel. It is **not** a printer,
scanner, or cash-drawer integration and makes no vendor compatibility claim.

## Scope

- Local-first menu screen backed by `MockWaiterEndpoint` (no network required).
- French/Arabic language switch with explicit LTR/RTL `Directionality`.
- `com.posapp/waiter_device` method channel with two methods:
  - `probeDevice`: returns device model and generic USB/NFC capability flags.
  - `sendTestJob`: returns a simulated job ID and status; it never sends bytes
    to a physical device.
- Android native implementation in `MainActivity.kt` as the vendor-SDK adapter
  boundary. Replace this class when a real peripheral SDK is available.

## Commands

```bash
cd apps/waiter-mobile
flutter analyze
flutter test
flutter build apk --debug
```

Artifacts are ignored by Git. An APK must be built on a machine with the
Android SDK; `flutter doctor -v` reports the toolchain used for the evidence.

## Limitations

- No Android device or emulator was attached when the spike was recorded, so
  the channel was verified through Flutter's mock binary messenger and the
  native Kotlin code was verified by compiling the debug APK.
- Capability flags describe the Android host only. They do not establish
  compatibility with any receipt printer, barcode scanner, or cash drawer.
- The API client is a mock. The production adapter will target the local
  NestJS API and will need its own offline/queue tests.
