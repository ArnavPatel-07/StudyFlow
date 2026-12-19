const mongoose = require('mongoose');
const Note = require('./Note');
const Group = require('../groups/Group');

// A note is accessible to its owner, or to any member of the study group it was shared to.
async function getAccessibleNote(noteId, userId) {
  if (!mongoose.isValidObjectId(noteId)) return null;
  const note = await Note.findOne({ _id: noteId, isDeleted: false });
  if (!note) return null;
  if (String(note.userId) === String(userId)) return note;
  if (note.groupId && (await Group.exists({ _id: note.groupId, 'members.userId': userId }))) return note;
  return null;
}

module.exports = { getAccessibleNote };
