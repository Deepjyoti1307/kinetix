import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'app/router.dart';
import 'theme/kinetix_theme.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const ProviderScope(child: KinetixApp()));
}

class KinetixApp extends ConsumerWidget {
  const KinetixApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final router = ref.watch(appRouterProvider);

    return MaterialApp.router(
      title: 'Kinetix',
      debugShowCheckedModeBanner: false,
      theme: KinetixTheme.dark,
      routerConfig: router,
    );
  }
}
