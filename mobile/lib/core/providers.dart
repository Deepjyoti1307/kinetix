import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../models/auth_models.dart';
import 'api/api_client.dart';
import 'storage/token_storage.dart';

final tokenStorageProvider = Provider<TokenStorage>(
  (ref) => SecureTokenStorage(),
);

final apiClientProvider = Provider<ApiClient>((ref) {
  final storage = ref.watch(tokenStorageProvider);
  return ApiClient(
    tokenStorage: storage,
    onUnauthorized: () {
      ref.read(authControllerProvider.notifier).markUnauthenticated();
    },
  );
});

enum AuthStatus { checking, authenticated, unauthenticated }

class AuthState {
  const AuthState({
    required this.status,
    this.user,
    this.errorMessage,
    this.isSubmitting = false,
  });

  final AuthStatus status;
  final AuthUser? user;
  final String? errorMessage;
  final bool isSubmitting;

  AuthState copyWith({
    AuthStatus? status,
    AuthUser? user,
    String? errorMessage,
    bool? isSubmitting,
    bool clearError = false,
  }) =>
      AuthState(
        status: status ?? this.status,
        user: user ?? this.user,
        errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
        isSubmitting: isSubmitting ?? this.isSubmitting,
      );
}

class AuthController extends Notifier<AuthState> {
  @override
  AuthState build() {
    Future.microtask(checkSession);
    return const AuthState(status: AuthStatus.checking);
  }

  Future<void> checkSession() async {
    state = state.copyWith(status: AuthStatus.checking, clearError: true);
    final storage = ref.read(tokenStorageProvider);
    final token = await storage.readToken();
    if (token == null || token.isEmpty) {
      state = const AuthState(status: AuthStatus.unauthenticated);
      return;
    }

    try {
      final api = ref.read(apiClientProvider);
      final session = await api.get<SessionStatus>(
        '/auth/session',
        decoder: (json) => SessionStatus.fromJson(json as Map<String, dynamic>),
      );
      if (session.authenticated && session.user != null) {
        state = AuthState(
          status: AuthStatus.authenticated,
          user: session.user,
        );
      } else {
        await storage.clearToken();
        state = const AuthState(status: AuthStatus.unauthenticated);
      }
    } catch (err) {
      state = AuthState(
        status: AuthStatus.unauthenticated,
        errorMessage: err.toString(),
      );
    }
  }

  Future<bool> verifyPin(String pin) async {
    state = state.copyWith(isSubmitting: true, clearError: true);
    try {
      final api = ref.read(apiClientProvider);
      final storage = ref.read(tokenStorageProvider);

      final nativeToken = await api.post<NativeSessionToken>(
        '/auth/mobile/pin/verify',
        data: {'pin': pin},
        decoder: (json) =>
            NativeSessionToken.fromJson(json as Map<String, dynamic>),
      );

      await storage.writeToken(nativeToken.accessToken);
      final session = await api.get<SessionStatus>(
        '/auth/session',
        decoder: (json) => SessionStatus.fromJson(json as Map<String, dynamic>),
      );

      state = AuthState(
        status: AuthStatus.authenticated,
        user: session.user,
      );
      return true;
    } catch (err) {
      state = state.copyWith(
        status: AuthStatus.unauthenticated,
        isSubmitting: false,
        errorMessage: err.toString().replaceFirst('ApiException(', '').split('): ').last,
      );
      return false;
    }
  }

  Future<void> logout() async {
    try {
      await ref.read(apiClientProvider).post<dynamic>('/auth/logout');
    } catch (_) {
      // Clear local credentials even if server is unreachable.
    }
    await ref.read(tokenStorageProvider).clearToken();
    state = const AuthState(status: AuthStatus.unauthenticated);
  }

  void markUnauthenticated() {
    state = const AuthState(status: AuthStatus.unauthenticated);
  }
}

final authControllerProvider = NotifierProvider<AuthController, AuthState>(
  AuthController.new,
);
