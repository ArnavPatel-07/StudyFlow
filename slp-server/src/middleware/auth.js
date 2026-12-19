const jwt = require('jsonwebtoken');
const { sendError } = require('../utils/response');

const protect = (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return sendError(res, 'Not authorized', 401, 'UNAUTHORIZED');
  }
  try {
    req.user = jwt.verify(header.split(' ')[1], process.env.JWT_SECRET); // { id, role }
    return next();
  } catch (err) {
    return sendError(res, 'Token invalid or expired', 401, 'TOKEN_INVALID');
  }
};

// Role-Based Access Control. The role is re-read from the DB so a demoted admin loses access immediately,
// instead of keeping it for the remaining life of an old token.
const authorize = (...roles) => async (req, res, next) => {
  const User = require('../modules/auth/User');
  const user = await User.findById(req.user.id).select('role');
  if (!user || !roles.includes(user.role)) {
    return sendError(res, 'You do not have permission to do this', 403, 'FORBIDDEN');
  }
  req.user.role = user.role;
  return next();
};

module.exports = { protect, authorize };
