const { v4: uuidv4 } = require("uuid");

function requestId(req, res, next) {
  const incomingRequestId = req.headers["x-request-id"];
  const normalizedRequestId =
    typeof incomingRequestId === "string" && incomingRequestId.trim()
      ? incomingRequestId.trim()
      : uuidv4();

  req.requestId = normalizedRequestId;
  res.setHeader("x-request-id", normalizedRequestId);

  next();
}

module.exports = { requestId };
