const { get } = require('../db');

const DEMO_USER_ID = 'demo-user-001';

function authMiddleware(req, res, next) {
  const user = get('SELECT id, email, name, stripe_customer_id, created_at FROM users WHERE id = ?', [DEMO_USER_ID]);
  req.user = user;
  next();
}

module.exports = authMiddleware;
