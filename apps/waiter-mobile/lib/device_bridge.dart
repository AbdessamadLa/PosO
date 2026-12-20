import 'package:flutter/services.dart';

class DeviceProbe {
  const DeviceProbe({
    required this.model,
    required this.usbHost,
    required this.nfc,
    required this.mock,
  });

  final String model;
  final bool usbHost;
  final bool nfc;
  final bool mock;
}

class MockJobResult {
  const MockJobResult({
    required this.jobId,
    required this.status,
    required this.mock,
  });

  final String jobId;
  final String status;
  final bool mock;
}

/// Native bridge proof only. It never sends data to a printer or scanner and
/// must not be presented as vendor compatibility evidence.
class DeviceBridge {
  const DeviceBridge({this.channel = const MethodChannel(_channelName)});

  static const String _channelName = 'com.posapp/waiter_device';
  static const String channelName = _channelName;

  final MethodChannel channel;

  Future<DeviceProbe> probe() async {
    final result = await channel.invokeMapMethod<String, Object>('probeDevice');
    if (result == null) throw const FormatException('EMPTY_DEVICE_PROBE');
    return DeviceProbe(
      model: result['model']?.toString() ?? 'unknown',
      usbHost: result['usbHost'] == true,
      nfc: result['nfc'] == true,
      mock: result['mock'] == true,
    );
  }

  Future<MockJobResult> sendTestJob() async {
    final result = await channel.invokeMapMethod<String, Object>('sendTestJob');
    if (result == null) throw const FormatException('EMPTY_TEST_JOB');
    return MockJobResult(
      jobId: result['jobId']?.toString() ?? 'unknown',
      status: result['status']?.toString() ?? 'unknown',
      mock: result['mock'] == true,
    );
  }
}
