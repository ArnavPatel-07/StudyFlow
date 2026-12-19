const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { isOriginAllowed } = require('./config/cors');
const Group = require('./modules/groups/Group');
const GroupMessage = require('./modules/groups/GroupMessage');
const User = require('./modules/auth/User');
const Note = require('./modules/notes/Note');
const { getAccessibleNote } = require('./modules/notes/access');

let io = null;
const saveTimers = new Map(); // noteId -> debounce timer

const emitToUser = (userId, event, payload) => { if (io) io.to(`user:${userId}`).emit(event, payload); };
const emitToGroup = (groupId, event, payload) => { if (io) io.to(`group:${groupId}`).emit(event, payload); };

async function onlineIn(room) {
  const sockets = await io.in(room).fetchSockets();
  const seen = new Map();
  sockets.forEach((s) => seen.set(s.data.userId, s.data.name));
  return [...seen].map(([id, name]) => ({ id, name }));
}

function init(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: (origin, cb) => cb(null, isOriginAllowed(origin)), credentials: true },
  });

  // Authenticate every socket with the same JWT the REST API uses
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.replace('Bearer ', '');
      const { id } = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(id).select('name');
      if (!user) return next(new Error('UNAUTHORIZED'));
      socket.data.userId = String(id);
      socket.data.name = user.name;
      return next();
    } catch {
      return next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket) => {
    const { userId, name } = socket.data;
    socket.join(`user:${userId}`); // personal room: notifications land here

    // ---- Study groups: presence + chat ----
    socket.on('group:join', async ({ groupId } = {}, ack) => {
      try {
        if (!(await Group.exists({ _id: groupId, 'members.userId': userId }))) return ack?.({ ok: false, error: 'Not a member' });
        socket.join(`group:${groupId}`);
        io.to(`group:${groupId}`).emit('group:presence', { groupId, online: await onlineIn(`group:${groupId}`) });
        return ack?.({ ok: true });
      } catch { return ack?.({ ok: false, error: 'Failed to join' }); }
    });

    socket.on('group:leave', async ({ groupId } = {}) => {
      socket.leave(`group:${groupId}`);
      io.to(`group:${groupId}`).emit('group:presence', { groupId, online: await onlineIn(`group:${groupId}`) });
    });

    socket.on('group:message', async ({ groupId, text } = {}, ack) => {
      try {
        const clean = String(text || '').trim().slice(0, 2000);
        if (!clean) return ack?.({ ok: false, error: 'Empty message' });
        if (!socket.rooms.has(`group:${groupId}`)) return ack?.({ ok: false, error: 'Join the group first' });
        const msg = await GroupMessage.create({ groupId, userId, userName: name, text: clean });
        io.to(`group:${groupId}`).emit('group:message', msg);
        return ack?.({ ok: true });
      } catch { return ack?.({ ok: false, error: 'Failed to send' }); }
    });

    // ---- Live collaborative note editing ----
    socket.on('note:join', async ({ noteId } = {}, ack) => {
      const note = await getAccessibleNote(noteId, userId);
      if (!note) return ack?.({ ok: false, error: 'No access' });
      socket.join(`note:${noteId}`);
      socket.to(`note:${noteId}`).emit('note:presence', { noteId, user: { id: userId, name }, joined: true });
      return ack?.({ ok: true, note: { id: note._id, title: note.title, content: note.content } });
    });

    socket.on('note:leave', ({ noteId } = {}) => {
      socket.leave(`note:${noteId}`);
      socket.to(`note:${noteId}`).emit('note:presence', { noteId, user: { id: userId, name }, joined: false });
    });

    socket.on('note:typing', ({ noteId } = {}) => {
      if (socket.rooms.has(`note:${noteId}`)) socket.to(`note:${noteId}`).emit('note:typing', { noteId, user: { id: userId, name } });
    });

    socket.on('note:edit', ({ noteId, title, content } = {}) => {
      if (!socket.rooms.has(`note:${noteId}`)) return;
      socket.to(`note:${noteId}`).emit('note:updated', { noteId, title, content, by: { id: userId, name } });
      // Persist (debounced) so a refresh keeps the latest collaborative text. Last write wins.
      clearTimeout(saveTimers.get(noteId));
      saveTimers.set(noteId, setTimeout(async () => {
        saveTimers.delete(noteId);
        const patch = { aiSummary: null };
        if (typeof content === 'string') patch.content = content.slice(0, 100000);
        if (typeof title === 'string' && title.trim()) patch.title = title.trim().slice(0, 200);
        await Note.updateOne({ _id: noteId, isDeleted: false }, patch).catch(() => {});
      }, 1000));
    });

    socket.on('disconnecting', () => {
      for (const room of socket.rooms) {
        if (room.startsWith('group:')) {
          setTimeout(async () => io.to(room).emit('group:presence', { groupId: room.slice(6), online: await onlineIn(room) }), 0);
        }
      }
    });
  });

  return io;
}

module.exports = { init, emitToUser, emitToGroup };
