export function errorHandler(err, req, res, next) {
  console.error('Error:', err);

  // Handle conflict errors (e.g., SKU already exists) before generic validation errors
  if (err.statusCode === 409) {
    return res.status(409).json({
      success: false,
      data: null,
      error: {
        message: err.message || 'Conflict',
        code: 'CONFLICT',
        details: err.errors
      }
    });
  }

  if (err.errors) {
    return res.status(err.statusCode || 400).json({
      success: false,
      data: null,
      error: {
        message: err.message,
        code: 'VALIDATION_ERROR',
        details: err.errors
      }
    });
  }

  if (err.name === 'ValidationError') {
    return res.status(400).json({
      success: false,
      data: null,
      error: {
        message: err.message,
        code: 'VALIDATION_ERROR',
        details: err.errors
      }
    });
  }

  const statusCode = err.statusCode || 500;
  const errorResponse = {
    success: false,
    data: null,
    error: {
      message: err.message || 'Internal Server Error',
      code: err.code || 'INTERNAL_ERROR'
    }
  };

  if (statusCode === 404) {
    errorResponse.error.code = 'NOT_FOUND';
  }

  return res.status(statusCode).json(errorResponse);
}

export function notFoundHandler(req, res) {
  return res.status(404).json({
    success: false,
    data: null,
    error: {
      message: `Route ${req.method} ${req.path} not found`,
      code: 'NOT_FOUND'
    }
  });
}