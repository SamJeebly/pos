"""Custom application exceptions for clean Service and Resource error handling."""


class APIException(Exception):
    status_code = 400
    code = "BAD_REQUEST"

    def __init__(self, message="Bad Request", status_code=None, errors=None, code=None):
        super().__init__(message)
        self.message = message
        if status_code is not None:
            self.status_code = status_code
        if code is not None:
            self.code = code
        self.errors = errors


class ValidationException(APIException):
    status_code = 400
    code = "VALIDATION_ERROR"


class UnauthorizedException(APIException):
    status_code = 401
    code = "UNAUTHORIZED"


class ForbiddenException(APIException):
    status_code = 403
    code = "FORBIDDEN"


class ResourceNotFoundException(APIException):
    status_code = 404
    code = "NOT_FOUND"


class ConflictException(APIException):
    status_code = 409
    code = "CONFLICT"
