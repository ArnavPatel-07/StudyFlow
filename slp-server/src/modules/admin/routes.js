const router = require('express').Router();
const { protect, authorize } = require('../../middleware/auth');
const c = require('./controller');

router.use(protect, authorize('admin'));
router.get('/stats', c.getStats);
router.get('/users', c.listUsers);
router.patch('/users/:id/role', c.setRole);

module.exports = router;
