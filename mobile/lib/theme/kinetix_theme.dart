import 'package:flutter/material.dart';

class KinetixColors {
  static const background = Color(0xFF0B0D12);
  static const surface = Color(0xFF141821);
  static const surfaceElevated = Color(0xFF1B2130);
  static const border = Color(0xFF262E40);
  static const primary = Color(0xFF4F8CFF);
  static const accent = Color(0xFF22D3EE);
  static const success = Color(0xFF22C55E);
  static const warning = Color(0xFFF59E0B);
  static const danger = Color(0xFFEF4444);
  static const textPrimary = Color(0xFFF8FAFC);
  static const textSecondary = Color(0xFF94A3B8);
}

class KinetixTheme {
  static ThemeData get dark {
    const scheme = ColorScheme.dark(
      primary: KinetixColors.primary,
      secondary: KinetixColors.accent,
      surface: KinetixColors.surface,
      error: KinetixColors.danger,
      onPrimary: Colors.white,
      onSurface: KinetixColors.textPrimary,
    );

    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      colorScheme: scheme,
      scaffoldBackgroundColor: KinetixColors.background,
      cardTheme: CardThemeData(
        color: KinetixColors.surface,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: const BorderSide(color: KinetixColors.border),
        ),
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: KinetixColors.background,
        foregroundColor: KinetixColors.textPrimary,
        elevation: 0,
        centerTitle: false,
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: KinetixColors.surface,
        indicatorColor: KinetixColors.primary.withValues(alpha: 0.18),
        labelTextStyle: WidgetStateProperty.all(
          const TextStyle(fontSize: 12, fontWeight: FontWeight.w500),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: KinetixColors.surfaceElevated,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: KinetixColors.border),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: KinetixColors.border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: KinetixColors.primary),
        ),
      ),
    );
  }
}
