class AuthUser {
  const AuthUser({
    required this.id,
    required this.email,
    required this.name,
    required this.hasPasskey,
    required this.hasPin,
    required this.createdAt,
  });

  final String id;
  final String email;
  final String name;
  final bool hasPasskey;
  final bool hasPin;
  final String createdAt;

  factory AuthUser.fromJson(Map<String, dynamic> json) => AuthUser(
        id: json['id'] as String,
        email: json['email'] as String,
        name: json['name'] as String,
        hasPasskey: json['hasPasskey'] as bool? ?? false,
        hasPin: json['hasPin'] as bool? ?? false,
        createdAt: json['createdAt'] as String? ?? '',
      );
}

class SessionStatus {
  const SessionStatus({
    required this.authenticated,
    this.user,
    this.expiresAt,
  });

  final bool authenticated;
  final AuthUser? user;
  final String? expiresAt;

  factory SessionStatus.fromJson(Map<String, dynamic> json) => SessionStatus(
        authenticated: json['authenticated'] as bool? ?? false,
        user: json['user'] != null
            ? AuthUser.fromJson(json['user'] as Map<String, dynamic>)
            : null,
        expiresAt: json['expiresAt'] as String?,
      );
}

class NativeSessionToken {
  const NativeSessionToken({
    required this.accessToken,
    required this.tokenType,
    required this.expiresAt,
  });

  final String accessToken;
  final String tokenType;
  final String expiresAt;

  factory NativeSessionToken.fromJson(Map<String, dynamic> json) =>
      NativeSessionToken(
        accessToken: json['accessToken'] as String,
        tokenType: json['tokenType'] as String? ?? 'Bearer',
        expiresAt: json['expiresAt'] as String,
      );
}
