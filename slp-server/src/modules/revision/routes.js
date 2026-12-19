const router = require('express').Router();
const { protect } = require('../../middleware/auth');
const { ai: aiLimiter } = require('../../middleware/rateLimit');
const c = require('./controller');

router.use(protect);
router.get('/due', c.getDue);
router.get('/stats', c.getStats);
router.get('/cards', c.listCards);
router.post('/cards', c.createCard);
router.delete('/cards/:id', c.deleteCard);
router.post('/cards/:id/review', c.reviewCard);
router.post('/generate/:noteId', aiLimiter, c.generateFromNote);

module.exports = router;
