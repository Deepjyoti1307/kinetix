import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_mobile/core/providers.dart';
import 'package:kinetix_mobile/core/storage/token_storage.dart';
import 'package:kinetix_mobile/features/auth/pin_lock_screen.dart';
import 'package:kinetix_mobile/theme/kinetix_theme.dart';

class _EmptyStorage implements TokenStorage {
  @override
  Future<void> clearToken() async {}

  @override
  Future<String?> readToken() async => null;

  @override
  Future<void> writeToken(String token) async {}
}

void main() {
  testWidgets('PinLockScreen renders PIN input and unlock button', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          tokenStorageProvider.overrideWithValue(_EmptyStorage()),
        ],
        child: MaterialApp(
          theme: KinetixTheme.dark,
          home: const PinLockScreen(),
        ),
      ),
    );
    await tester.pump();

    expect(find.text('Kinetix'), findsOneWidget);
    expect(find.text('Unlock with PIN'), findsOneWidget);
    expect(find.byType(TextField), findsOneWidget);
  });
}
