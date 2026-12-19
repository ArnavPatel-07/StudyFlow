const router = require('express').Router();
const { protect } = require('../../middleware/auth');
const c = require('./controller');

router.use(protect);
router.get('/', c.listGroups);
router.post('/', c.createGroup);
router.post('/join', c.joinGroup);
router.get('/:id', c.getGroup);
router.delete('/:id', c.deleteGroup);
router.post('/:id/leave', c.leaveGroup);
router.get('/:id/messages', c.getMessages);
router.post('/:id/messages', c.postMessage);
router.get('/:id/notes', c.listGroupNotes);
router.post('/:id/notes/:noteId', c.shareNote);
router.delete('/:id/notes/:noteId', c.unshareNote);

module.exports = router;
