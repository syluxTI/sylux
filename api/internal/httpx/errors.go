package httpx

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
)

type ErrorCode string

const (
	CodeUnauthorized            ErrorCode = "unauthorized"
	CodeForbidden               ErrorCode = "forbidden"
	CodeNotFound                ErrorCode = "not_found"
	CodeConflict                ErrorCode = "conflict"
	CodeValidation              ErrorCode = "validation_failed"
	CodeRateLimited             ErrorCode = "rate_limited"
	CodeInternal                ErrorCode = "internal_error"
	CodeUnavailable             ErrorCode = "service_unavailable"
	CodeIntegrationUnconfigured ErrorCode = "integration_unconfigured"
	CodeIntegrationUnreachable  ErrorCode = "integration_unreachable"
)

type ErrorDetail struct {
	Field   string `json:"field"`
	Message string `json:"message"`
}

type ErrorBody struct {
	Code          ErrorCode     `json:"code"`
	Message       string        `json:"message"`
	Details       []ErrorDetail `json:"details,omitempty"`
	CorrelationID string        `json:"correlationId"`
}

type ErrorEnvelope struct {
	Error ErrorBody `json:"error"`
}

type APIError struct {
	Status  int
	Code    ErrorCode
	Message string
	Details []ErrorDetail
	Cause   error
}

func (e *APIError) Error() string {
	if e.Cause != nil {
		return e.Message + ": " + e.Cause.Error()
	}
	return e.Message
}

func (e *APIError) Unwrap() error { return e.Cause }

func NewError(status int, code ErrorCode, message string) *APIError {
	return &APIError{Status: status, Code: code, Message: message}
}

func Unauthorized(message string) *APIError {
	return NewError(http.StatusUnauthorized, CodeUnauthorized, message)
}

func Forbidden(message string) *APIError {
	return NewError(http.StatusForbidden, CodeForbidden, message)
}

func NotFound(message string) *APIError {
	return NewError(http.StatusNotFound, CodeNotFound, message)
}

func Conflict(message string) *APIError {
	return NewError(http.StatusConflict, CodeConflict, message)
}

func Validation(message string, details ...ErrorDetail) *APIError {
	return &APIError{
		Status:  http.StatusUnprocessableEntity,
		Code:    CodeValidation,
		Message: message,
		Details: details,
	}
}

func Internal(message string, cause error) *APIError {
	return &APIError{Status: http.StatusInternalServerError, Code: CodeInternal, Message: message, Cause: cause}
}

func Unavailable(message string, cause error) *APIError {
	return &APIError{Status: http.StatusServiceUnavailable, Code: CodeUnavailable, Message: message, Cause: cause}
}

func IntegrationUnconfigured(name string) *APIError {
	return &APIError{
		Status:  http.StatusFailedDependency,
		Code:    CodeIntegrationUnconfigured,
		Message: "A integração " + name + " ainda não foi configurada nesta instalação.",
	}
}

func IntegrationUnreachable(name string, cause error) *APIError {
	return &APIError{
		Status:  http.StatusFailedDependency,
		Code:    CodeIntegrationUnreachable,
		Message: "A integração " + name + " está configurada mas não respondeu.",
		Cause:   cause,
	}
}

func Fail(c *gin.Context, err error) {
	var apiErr *APIError
	if !errors.As(err, &apiErr) {
		apiErr = Internal("Falha inesperada ao processar a requisição.", err)
	}
	if apiErr.Cause != nil {
		_ = c.Error(apiErr.Cause)
	}
	c.AbortWithStatusJSON(apiErr.Status, ErrorEnvelope{Error: ErrorBody{
		Code:          apiErr.Code,
		Message:       apiErr.Message,
		Details:       apiErr.Details,
		CorrelationID: CorrelationID(c),
	}})
}

func OK(c *gin.Context, body any) {
	c.JSON(http.StatusOK, body)
}

func NoContent(c *gin.Context) {
	c.Status(http.StatusNoContent)
}
