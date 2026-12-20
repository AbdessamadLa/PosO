import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:waiter_mobile/device_bridge.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  const channel = MethodChannel(DeviceBridge.channelName);
  final calls = <MethodCall>[];

  setUp(() {
    calls.clear();
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(channel, (call) async {
          calls.add(call);
          if (call.method == 'probeDevice') {
            return <String, Object>{
              'model': 'Emulator',
              'usbHost': false,
              'nfc': true,
              'mock': true,
            };
          }
          return <String, Object>{
            'jobId': 'MOCK-9',
            'status': 'simulated',
            'mock': true,
          };
        });
  });

  tearDown(() {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(channel, null);
  });

  test('maps native probe response', () async {
    const bridge = DeviceBridge();

    final probe = await bridge.probe();

    expect(calls.single.method, 'probeDevice');
    expect(probe.model, 'Emulator');
    expect(probe.usbHost, isFalse);
    expect(probe.nfc, isTrue);
    expect(probe.mock, isTrue);
  });

  test('maps mock job response', () async {
    const bridge = DeviceBridge();

    final job = await bridge.sendTestJob();

    expect(calls.single.method, 'sendTestJob');
    expect(job.jobId, 'MOCK-9');
    expect(job.status, 'simulated');
    expect(job.mock, isTrue);
  });
}
