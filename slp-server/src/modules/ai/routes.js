const router = require('express').Router();
const { protect } = require('../../middleware/auth');
const { ai: aiLimiter } = require('../../middleware/rateLimit');
const { summarizeNote, getRecommendations, askAboutNote } = require('./controller');

router.use(protect, aiLimiter);
router.post('/summarize/:id', summarizeNote);
router.post('/ask', askAboutNote);
router.get('/recommendations', getRecommendations);

module.exports = router;
