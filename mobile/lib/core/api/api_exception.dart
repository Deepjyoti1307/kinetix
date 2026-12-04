class ApiException implements Exception {
  const ApiException({
    required this.code,
    required this.message,
    this.statusCode,
    this.requestId,
    this.isNetworkError = false,
  });

  final String code;
  final String message;
  final int? statusCode;
  final String? requestId;
  final bool isNetworkError;

  @override
  String toString() => 'ApiException($code, status=$statusCode): $message';
}
