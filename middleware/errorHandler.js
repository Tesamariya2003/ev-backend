const errorHandler = (err, req, res, next) => {
    let error = { ...err };
    error.message = err.message;

    // Log error with request ID
    console.error(`[${req.requestId}] Error:`, err.stack);

    // Mongoose bad ObjectId
    if (err.name === 'CastError') {
        const message = 'Resource not found';
        error = { message, statusCode: 404, errorCode: 'RESOURCE_NOT_FOUND' };
    }

    // Mongoose duplicate key
    if (err.code === 11000) {
        const field = Object.keys(err.keyValue)[0];
        const value = Object.values(err.keyValue)[0];
        const message = `${field} "${value}" already exists`;
        error = { message, statusCode: 400, errorCode: 'DUPLICATE_FIELD' };
    }

    // Mongoose validation error
    if (err.name === 'ValidationError') {
        const messages = Object.values(err.errors).map(val => val.message);
        const message = messages.join(', ');
        error = { message, statusCode: 400, errorCode: 'VALIDATION_ERROR', details: err.errors };
    }

    // JWT errors
    if (err.name === 'JsonWebTokenError') {
        const message = 'Invalid token';
        error = { message, statusCode: 401, errorCode: 'INVALID_TOKEN' };
    }

    if (err.name === 'TokenExpiredError') {
        const message = 'Token expired';
        error = { message, statusCode: 401, errorCode: 'TOKEN_EXPIRED' };
    }

    // File upload errors
    if (err.code === 'LIMIT_FILE_SIZE') {
        const message = 'File size too large';
        error = { message, statusCode: 400, errorCode: 'FILE_TOO_LARGE' };
    }

    if (err.code === 'LIMIT_UNEXPECTED_FILE') {
        const message = 'Too many files uploaded';
        error = { message, statusCode: 400, errorCode: 'TOO_MANY_FILES' };
    }

    if (err.message === 'Only image files are allowed!') {
        const message = 'Only image files are allowed';
        error = { message, statusCode: 400, errorCode: 'INVALID_FILE_TYPE' };
    }

    // App-specific errors
    if (err.name === 'BookingConflictError') {
        const message = 'Time slot is already booked';
        error = { message, statusCode: 409, errorCode: 'BOOKING_CONFLICT' };
    }

    if (err.name === 'StationNotActiveError') {
        const message = 'Station is not active';
        error = { message, statusCode: 400, errorCode: 'STATION_NOT_ACTIVE' };
    }

    if (err.name === 'StationNotFoundError') {
        const message = 'Station not found';
        error = { message, statusCode: 404, errorCode: 'STATION_NOT_FOUND' };
    }

    if (err.name === 'UserNotActiveError') {
        const message = 'User account is deactivated';
        error = { message, statusCode: 401, errorCode: 'USER_NOT_ACTIVE' };
    }

    // Rate limiting errors
    if (err.message && err.message.includes('Too many requests')) {
        const message = 'Too many requests, please try again later';
        error = { message, statusCode: 429, errorCode: 'RATE_LIMIT_EXCEEDED' };
    }

    // Default error
    if (!error.statusCode) {
        error = {
            message: error.message || 'Server Error',
            statusCode: 500,
            errorCode: 'INTERNAL_SERVER_ERROR'
        };
    }

    res.status(error.statusCode).json({
        success: false,
        message: error.message,
        errorCode: error.errorCode,
        requestId: req.requestId,
        ...(error.details && { details: error.details }),
        ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
    });
};

module.exports = errorHandler;