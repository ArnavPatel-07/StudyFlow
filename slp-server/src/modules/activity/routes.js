const router = require('express').Router();
const { protect } = require('../../middleware/auth');
const { logStudySession, getActivity } = require('./controller');

router.use(protect);
router.get('/', getActivity);
router.post('/study-session', logStudySession);

module.exports = router;
