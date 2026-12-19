const router = require('express').Router();
const { protect } = require('../../middleware/auth');
const { getOverview, getInsights, getProgress } = require('./controller');

router.use(protect);
router.get('/overview', getOverview);
router.get('/insights', getInsights);
router.get('/progress', getProgress);

module.exports = router;
