import 'package:flutter/material.dart';

/// Farben der App (gleiche Werte wie die Webseite).
@immutable
class RStyle extends ThemeExtension<RStyle> {
  const RStyle({
    required this.bg,
    required this.panel,
    required this.panel2,
    required this.line,
    required this.ink,
    required this.muted,
    required this.accent,
    required this.accentInk,
    required this.cloud,
    required this.open,
    required this.warn,
    required this.bad,
  });

  static const dark = RStyle(
    bg: Color(0xFF0A0E13),
    panel: Color(0xFF131A23),
    panel2: Color(0xFF18212C),
    line: Color(0xFF243040),
    ink: Color(0xFFE9EEF5),
    muted: Color(0xFF8D9BAD),
    accent: Color(0xFF35D8C6),
    accentInk: Color(0xFF04201D),
    cloud: Color(0xFF7EA6FF),
    open: Color(0xFF3FDC96),
    warn: Color(0xFFF6B94B),
    bad: Color(0xFFFF7A7A),
  );

  static const light = RStyle(
    bg: Color(0xFFF4F6F9),
    panel: Color(0xFFFFFFFF),
    panel2: Color(0xFFF6F8FB),
    line: Color(0xFFD9E0EA),
    ink: Color(0xFF121A24),
    muted: Color(0xFF5B6878),
    accent: Color(0xFF0C9C8C),
    accentInk: Color(0xFFFFFFFF),
    cloud: Color(0xFF3B6EE8),
    open: Color(0xFF14925F),
    warn: Color(0xFFB97800),
    bad: Color(0xFFC93C3C),
  );

  final Color bg;
  final Color panel;
  final Color panel2;
  final Color line;
  final Color ink;
  final Color muted;
  final Color accent;
  final Color accentInk;
  final Color cloud;
  final Color open;
  final Color warn;
  final Color bad;

  static RStyle of(BuildContext context) => Theme.of(context).extension<RStyle>() ?? dark;

  /// Farbe eines Modells: offen = grün, Cloud = blau.
  Color typeColor(bool isOpen) => isOpen ? open : cloud;

  @override
  RStyle copyWith({Color? bg}) => RStyle(
    bg: bg ?? this.bg,
    panel: panel,
    panel2: panel2,
    line: line,
    ink: ink,
    muted: muted,
    accent: accent,
    accentInk: accentInk,
    cloud: cloud,
    open: open,
    warn: warn,
    bad: bad,
  );

  @override
  RStyle lerp(ThemeExtension<RStyle>? other, double t) => t < 0.5 ? this : (other as RStyle? ?? this);
}

ThemeData watcherTheme(Brightness brightness) {
  final s = brightness == Brightness.dark ? RStyle.dark : RStyle.light;
  final scheme = ColorScheme.fromSeed(seedColor: s.accent, brightness: brightness).copyWith(
    primary: s.accent,
    onPrimary: s.accentInk,
    surface: s.bg,
    onSurface: s.ink,
    surfaceContainerHighest: s.panel2,
    outline: s.line,
    error: s.bad,
  );
  return ThemeData(
    useMaterial3: true,
    brightness: brightness,
    colorScheme: scheme,
    scaffoldBackgroundColor: s.bg,
    extensions: [s],
    appBarTheme: AppBarTheme(backgroundColor: s.bg, foregroundColor: s.ink, elevation: 0, scrolledUnderElevation: 0, centerTitle: false),
    cardTheme: CardThemeData(color: s.panel, elevation: 0, margin: EdgeInsets.zero, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: BorderSide(color: s.line))),
    dividerTheme: DividerThemeData(color: s.line, space: 1),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: s.panel,
      indicatorColor: s.accent.withValues(alpha: 0.2),
      labelTextStyle: WidgetStatePropertyAll(TextStyle(fontSize: 12, color: s.ink)),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: s.panel,
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: BorderSide(color: s.line)),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: BorderSide(color: s.line)),
    ),
    snackBarTheme: SnackBarThemeData(backgroundColor: s.panel2, contentTextStyle: TextStyle(color: s.ink), behavior: SnackBarBehavior.floating),
    dialogTheme: DialogThemeData(backgroundColor: s.panel),
    textTheme: Typography.material2021().black.apply(bodyColor: s.ink, displayColor: s.ink),
  );
}
