const router = require('express').Router();
const { protect } = require('../../middleware/auth');
const c = require('./controller');

router.use(protect);
router.get('/', c.getTasks);
router.post('/', c.createTask);
router.put('/:id', c.updateTask);
router.patch('/:id/status', c.updateStatus);
router.delete('/:id', c.deleteTask);

module.exports = router;