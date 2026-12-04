import 'dart:io';
import 'package:dio/dio.dart';
import '../config/app_config.dart';
import '../storage/token_storage.dart';
import 'api_exception.dart';

class ApiClient {
  ApiClient({
    required this.tokenStorage,
    Dio? dio,
    this.onUnauthorized,
  }) : _dio = dio ??
            Dio(
              BaseOptions(
                baseUrl: AppConfig.apiBaseUrl,
                connectTimeout: const Duration(seconds: 15),
                receiveTimeout: const Duration(seconds: 20),
                headers: {'Content-Type': 'application/json'},
              ),
            ) {
    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final token = await tokenStorage.readToken();
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          handler.next(options);
        },
        onError: (error, handler) async {
          if (error.response?.statusCode == 401) {
            await tokenStorage.clearToken();
            onUnauthorized?.call();
          }
          handler.next(error);
        },
      ),
    );
  }

  final TokenStorage tokenStorage;
  final void Function()? onUnauthorized;
  final Dio _dio;

  Future<T> get<T>(
    String path, {
    Map<String, dynamic>? queryParameters,
    T Function(dynamic json)? decoder,
  }) =>
      _request<T>(
        'GET',
        path,
        queryParameters: queryParameters,
        decoder: decoder,
      );

  Future<T> post<T>(
    String path, {
    Object? data,
    Map<String, dynamic>? queryParameters,
    T Function(dynamic json)? decoder,
  }) =>
      _request<T>(
        'POST',
        path,
        data: data,
        queryParameters: queryParameters,
        decoder: decoder,
      );

  Future<T> put<T>(
    String path, {
    Object? data,
    T Function(dynamic json)? decoder,
  }) =>
      _request<T>('PUT', path, data: data, decoder: decoder);

  Future<T> patch<T>(
    String path, {
    Object? data,
    T Function(dynamic json)? decoder,
  }) =>
      _request<T>('PATCH', path, data: data, decoder: decoder);

  Future<T> delete<T>(
    String path, {
    Object? data,
    T Function(dynamic json)? decoder,
  }) =>
      _request<T>('DELETE', path, data: data, decoder: decoder);

  Future<T> _request<T>(
    String method,
    String path, {
    Object? data,
    Map<String, dynamic>? queryParameters,
    T Function(dynamic json)? decoder,
  }) async {
    try {
      final response = await _dio.request<dynamic>(
        path,
        data: data,
        queryParameters: queryParameters,
        options: Options(method: method),
      );
      return _unwrap<T>(response.data, decoder);
    } on DioException catch (error) {
      throw _mapDioError(error);
    }
  }

  Future<String> uploadFileToCloudinary({
    required String uploadUrl,
    required File file,
    required Map<String, dynamic> fields,
  }) async {
    final formData = FormData.fromMap({
      ...fields,
      'file': await MultipartFile.fromFile(file.path),
    });

    final uploadDio = Dio();
    try {
      final response = await uploadDio.post<Map<String, dynamic>>(
        uploadUrl,
        data: formData,
      );
      final secureUrl = response.data?['secure_url'] as String?;
      if (secureUrl == null || secureUrl.isEmpty) {
        throw const ApiException(
          code: 'CLOUDINARY_UPLOAD_FAILED',
          message: 'Cloudinary did not return a secure URL',
        );
      }
      return secureUrl;
    } on DioException catch (error) {
      throw _mapDioError(error);
    }
  }

  T _unwrap<T>(dynamic body, T Function(dynamic json)? decoder) {
    if (body is Map<String, dynamic> && body.containsKey('success')) {
      final success = body['success'] == true;
      if (!success) {
        final error = body['error'] as Map<String, dynamic>?;
        throw ApiException(
          code: error?['code'] as String? ?? 'API_ERROR',
          message: error?['message'] as String? ?? 'Request failed',
          requestId: body['requestId'] as String?,
        );
      }
      final payload = body['data'];
      if (decoder != null) {
        return decoder(payload);
      }
      return payload as T;
    }

    if (decoder != null) {
      return decoder(body);
    }
    return body as T;
  }

  ApiException _mapDioError(DioException error) {
    if (error.type == DioExceptionType.connectionError ||
        error.type == DioExceptionType.connectionTimeout ||
        error.type == DioExceptionType.receiveTimeout ||
        error.type == DioExceptionType.sendTimeout) {
      return const ApiException(
        code: 'NETWORK_ERROR',
        message: 'Unable to reach Kinetix API. Check your connection and try again.',
        isNetworkError: true,
      );
    }

    final statusCode = error.response?.statusCode;
    final data = error.response?.data;
    if (data is Map<String, dynamic>) {
      final errObj = data['error'] as Map<String, dynamic>?;
      if (errObj != null) {
        return ApiException(
          code: errObj['code'] as String? ?? 'API_ERROR',
          message: errObj['message'] as String? ?? 'Request failed',
          statusCode: statusCode,
          requestId: data['requestId'] as String?,
        );
      }
    }

    return ApiException(
      code: 'HTTP_ERROR',
      message: error.message ?? 'Unexpected server error',
      statusCode: statusCode,
    );
  }
}
