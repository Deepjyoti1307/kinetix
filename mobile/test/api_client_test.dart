import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_mobile/core/api/api_client.dart';
import 'package:kinetix_mobile/core/api/api_exception.dart';
import 'package:kinetix_mobile/core/storage/token_storage.dart';

class _MemoryTokenStorage implements TokenStorage {
  String? token;

  @override
  Future<void> clearToken() async => token = null;

  @override
  Future<String?> readToken() async => token;

  @override
  Future<void> writeToken(String value) async => token = value;
}

class _StubAdapter implements HttpClientAdapter {
  _StubAdapter(this.handler);

  final ResponseBody Function(RequestOptions options) handler;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStream,
    Future<void>? cancelFuture,
  ) async =>
      handler(options);
}

void main() {
  test('injects bearer token and unwraps ApiResponse data', () async {
    final storage = _MemoryTokenStorage()..token = 'native-secret-token';
    String? capturedAuth;

    final dio = Dio(BaseOptions(baseUrl: 'http://localhost:4000/api/v1'));
    dio.httpClientAdapter = _StubAdapter((options) {
      capturedAuth = options.headers['Authorization'] as String?;
      return ResponseBody.fromString(
        '{"success":true,"data":{"ok":true},"timestamp":"2026-12-04T00:00:00Z"}',
        200,
        headers: {
          Headers.contentTypeHeader: [Headers.jsonContentType],
        },
      );
    });

    final client = ApiClient(tokenStorage: storage, dio: dio);
    final result = await client.get<Map<String, dynamic>>('/health');

    expect(capturedAuth, 'Bearer native-secret-token');
    expect(result['ok'], true);
  });

  test('clears token and invokes onUnauthorized on 401 response', () async {
    final storage = _MemoryTokenStorage()..token = 'expired-token';
    var unauthorizedCalled = false;

    final dio = Dio(BaseOptions(baseUrl: 'http://localhost:4000/api/v1'));
    dio.httpClientAdapter = _StubAdapter((_) {
      return ResponseBody.fromString(
        '{"success":false,"error":{"code":"UNAUTHORIZED","message":"Session expired"}}',
        401,
        headers: {
          Headers.contentTypeHeader: [Headers.jsonContentType],
        },
      );
    });

    final client = ApiClient(
      tokenStorage: storage,
      dio: dio,
      onUnauthorized: () => unauthorizedCalled = true,
    );

    await expectLater(
      client.get<dynamic>('/account/profile'),
      throwsA(
        isA<ApiException>()
            .having((e) => e.code, 'code', 'UNAUTHORIZED')
            .having((e) => e.statusCode, 'statusCode', 401),
      ),
    );
    expect(storage.token, isNull);
    expect(unauthorizedCalled, isTrue);
  });
}
