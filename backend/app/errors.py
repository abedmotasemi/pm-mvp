"""Errors that become an HTTP response with the matching status code."""


class AppError(Exception):
    status_code = 400


class NotFoundError(AppError):
    status_code = 404


class ForbiddenError(AppError):
    status_code = 403


class ConflictError(AppError):
    status_code = 409


class InvalidError(AppError):
    status_code = 422
