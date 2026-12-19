const sendSuccess = (res, data, statusCode = 200, message = '') => {
  res.status(statusCode).json({
    success: true,
    message,
    data
  });
};

const sendError = (res, message, statusCode = 500, code = 'SERVER_ERROR') => {
  res.status(statusCode).json({
    success: false,
    error: { code, message }
  });
};

module.exports = { sendSuccess, sendError };