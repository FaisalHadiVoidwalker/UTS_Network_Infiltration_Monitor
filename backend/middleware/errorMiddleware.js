function notFound(req, res, next) {
  res.status(404).json({
    message: `Route ${req.originalUrl} was not found.`,
  });
}

function errorHandler(err, req, res, next) {
  console.error(err);

  const statusCode = res.statusCode === 200 ? 500 : res.statusCode;

  res.status(statusCode).json({
    message: err.message || "Internal server error.",
  });
}

module.exports = {
  notFound,
  errorHandler,
};
