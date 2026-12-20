import 'package:flutter_test/flutter_test.dart';
import 'package:waiter_mobile/waiter_api_client.dart';

void main() {
  test('mock endpoint returns a local menu', () async {
    const endpoint = MockWaiterEndpoint();

    final items = await endpoint.fetchMenu();

    expect(items, hasLength(3));
    expect(items.first.name, 'Café Noir');
    expect(items.first.priceCents, 1200);
  });
}
