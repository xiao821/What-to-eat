import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:foodnote/main.dart';

void main() {
  testWidgets('shows the private diary login screen', (tester) async {
    await tester
        .pumpWidget(MaterialApp(home: LoginPage(api: Api(), onLogin: (_) {})));
    expect(find.text('我的食记'), findsOneWidget);
    expect(find.text('登录'), findsOneWidget);
    expect(find.byType(TextField), findsNWidgets(2));
  });
}
