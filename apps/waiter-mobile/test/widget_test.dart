import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:waiter_mobile/device_bridge.dart';
import 'package:waiter_mobile/main.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(
          const MethodChannel(DeviceBridge.channelName),
          (call) async {
            switch (call.method) {
              case 'probeDevice':
                return <String, Object>{
                  'model': 'Pixel Test',
                  'usbHost': true,
                  'nfc': false,
                  'mock': true,
                };
              case 'sendTestJob':
                return <String, Object>{
                  'jobId': 'MOCK-1',
                  'status': 'simulated',
                  'mock': true,
                };
              default:
                return null;
            }
          },
        );
  });

  tearDown(() {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(
          const MethodChannel(DeviceBridge.channelName),
          null,
        );
  });

  testWidgets('renders the mock menu and invokes the native bridge', (
    tester,
  ) async {
    await tester.pumpWidget(const WaiterApp());
    await tester.pumpAndSettle();

    expect(find.text('Waiter orders'), findsOneWidget);
    expect(find.text('Café Noir'), findsOneWidget);
    expect(find.text('12.00 MAD'), findsOneWidget);

    await tester.tap(find.text('Probe device'));
    await tester.pumpAndSettle();

    expect(
      find.textContaining('Model: Pixel Test · USB: yes · NFC: no'),
      findsOneWidget,
    );

    await tester.tap(find.text('Mock device test'));
    await tester.pumpAndSettle();

    expect(
      find.textContaining('Mock only · Job MOCK-1 · status: simulated'),
      findsOneWidget,
    );
    expect(
      find.textContaining('No printer or scanner compatibility claim'),
      findsOneWidget,
    );
  });

  testWidgets('switches to Arabic and RTL', (tester) async {
    await tester.pumpWidget(const WaiterApp());
    await tester.pumpAndSettle();

    await tester.tap(find.text('العربية'));
    await tester.pumpAndSettle();

    expect(find.text('طلبات النادل'), findsOneWidget);
    expect(find.text('القائمة'), findsOneWidget);
    expect(
      Directionality.of(tester.element(find.byType(WaiterHome))),
      TextDirection.rtl,
    );
  });
}
