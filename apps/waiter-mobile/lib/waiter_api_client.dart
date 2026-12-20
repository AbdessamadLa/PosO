class MenuItem {
  const MenuItem({
    required this.id,
    required this.name,
    required this.priceCents,
  });

  final String id;
  final String name;
  final int priceCents;
}

/// Mock endpoint for the S-08 spike. A real build will point this adapter at
/// the local NestJS API; no network or hardware is required for this proof.
abstract class WaiterEndpoint {
  Future<List<MenuItem>> fetchMenu();
}

class MockWaiterEndpoint implements WaiterEndpoint {
  const MockWaiterEndpoint();

  @override
  Future<List<MenuItem>> fetchMenu() async {
    return const [
      MenuItem(id: 'coffee', name: 'Café Noir', priceCents: 1200),
      MenuItem(id: 'tea', name: 'Thé à la menthe', priceCents: 1000),
      MenuItem(id: 'croissant', name: 'Croissant', priceCents: 800),
    ];
  }
}
