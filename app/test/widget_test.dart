import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:foodnote/main.dart';

void main() {
  testWidgets('shows the 吃了没 login screen and connection diagnostic', (tester) async {
    await tester
        .pumpWidget(MaterialApp(home: LoginPage(api: Api(), onLogin: (_) async {})));
    expect(find.text('吃了没'), findsOneWidget);
    expect(find.text('测试服务器连接'), findsOneWidget);
    expect(find.text('登录'), findsOneWidget);
    expect(find.byType(TextField), findsNWidgets(2));
  });
}
