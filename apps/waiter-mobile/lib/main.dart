import 'package:material_ui/material_ui.dart';

import 'device_bridge.dart';
import 'waiter_api_client.dart';
import 'waiter_l10n.dart';

void main() {
  runApp(const WaiterApp());
}

class WaiterApp extends StatefulWidget {
  const WaiterApp({super.key});

  @override
  State<WaiterApp> createState() => _WaiterAppState();
}

class _WaiterAppState extends State<WaiterApp> {
  String _locale = 'fr';

  @override
  Widget build(BuildContext context) {
    final l10n = WaiterL10n(_locale);
    return MaterialApp(
      title: l10n.title,
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorSchemeSeed: const Color(0xFF2E7D32),
        useMaterial3: true,
      ),
      builder: (context, child) => Directionality(
        textDirection: l10n.isArabic ? TextDirection.rtl : TextDirection.ltr,
        child: child ?? const SizedBox.shrink(),
      ),
      home: WaiterHome(
        l10n: l10n,
        onLanguageChanged: () {
          setState(() {
            _locale = l10n.isArabic ? 'fr' : 'ar';
          });
        },
      ),
    );
  }
}

class WaiterHome extends StatefulWidget {
  const WaiterHome({
    super.key,
    required this.l10n,
    required this.onLanguageChanged,
    this.endpoint,
    this.bridge,
  });

  final WaiterL10n l10n;
  final VoidCallback onLanguageChanged;
  final WaiterEndpoint? endpoint;
  final DeviceBridge? bridge;

  @override
  State<WaiterHome> createState() => _WaiterHomeState();
}

class _WaiterHomeState extends State<WaiterHome> {
  late final Future<List<MenuItem>> _menu;
  late final WaiterEndpoint _endpoint;
  late final DeviceBridge _bridge;
  DeviceProbe? _probe;
  MockJobResult? _job;
  String? _error;
  bool _working = false;

  @override
  void initState() {
    super.initState();
    _endpoint = widget.endpoint ?? const MockWaiterEndpoint();
    _bridge = widget.bridge ?? const DeviceBridge();
    _menu = _endpoint.fetchMenu();
  }

  Future<void> _probeDevice() async {
    setState(() {
      _working = true;
      _error = null;
    });
    try {
      final probe = await _bridge.probe();
      if (!mounted) return;
      setState(() => _probe = probe);
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _working = false);
    }
  }

  Future<void> _sendTestJob() async {
    setState(() {
      _working = true;
      _error = null;
    });
    try {
      final job = await _bridge.sendTestJob();
      if (!mounted) return;
      setState(() => _job = job);
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _working = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = widget.l10n;
    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.title),
        actions: [
          TextButton(
            onPressed: widget.onLanguageChanged,
            child: Text(l10n.languageButton),
          ),
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(l10n.subtitle, style: Theme.of(context).textTheme.bodyMedium),
            const SizedBox(height: 24),
            Text(l10n.menuTitle, style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 8),
            FutureBuilder<List<MenuItem>>(
              future: _menu,
              builder: (context, snapshot) {
                if (!snapshot.hasData) {
                  return const Center(child: CircularProgressIndicator());
                }
                return Column(
                  children: [
                    for (final item in snapshot.data!)
                      Card(
                        child: ListTile(
                          title: Text(item.name),
                          trailing: Text(l10n.itemPrice(item.priceCents)),
                        ),
                      ),
                  ],
                );
              },
            ),
            const SizedBox(height: 24),
            Text(
              l10n.deviceTitle,
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 12,
              children: [
                FilledButton(
                  onPressed: _working ? null : _probeDevice,
                  child: Text(l10n.probeButton),
                ),
                FilledButton.tonal(
                  onPressed: _working ? null : _sendTestJob,
                  child: Text(l10n.testButton),
                ),
              ],
            ),
            if (_working) LinearProgressIndicator(key: Key('working')),
            if (_error != null)
              Text(
                _error!,
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
            if (_probe != null)
              Padding(
                padding: const EdgeInsets.only(top: 12),
                child: Text(
                  l10n.probeResult(_probe!.model, _probe!.usbHost, _probe!.nfc),
                ),
              ),
            if (_job != null)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Text(
                  '${l10n.mockOnly} · ${l10n.testResult(_job!.jobId, _job!.status)}',
                ),
              ),
            const SizedBox(height: 16),
            Text(
              l10n.noHardwareClaim,
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ],
        ),
      ),
    );
  }
}
