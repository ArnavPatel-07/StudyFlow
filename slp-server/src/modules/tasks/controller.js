const Task = require('./Task');
const { sendSuccess } = require('../../utils/response');
const { HttpError } = require('../../utils/errors');
const { logActivity } = require('../../utils/activity');
const { pick, parseDate } = require('../../utils/pick');

const STATUSES = ['todo', 'in_progress', 'done'];
const PRIORITIES = ['low', 'medium', 'high'];

function applyStatus(task, status) {
  if (!STATUSES.includes(status)) throw new HttpError(400, 'Invalid status');
  const becameDone = status === 'done' && task.status !== 'done';
  task.status = status;
  task.completedAt = status === 'done' ? (task.completedAt || new Date()) : null;
  return becameDone;
}

exports.getTasks = async (req, res) => {
  const filter = { userId: req.user.id, isDeleted: false };
  if (typeof req.query.status === 'string' && STATUSES.includes(req.query.status)) filter.status = req.query.status;
  const tasks = await Task.find(filter).sort({ createdAt: -1 });
  sendSuccess(res, tasks);
};

exports.createTask = async (req, res) => {
  const body = pick(req.body, ['title', 'description', 'priority', 'status', 'dueDate', 'reminderAt']);
  if (typeof body.title !== 'string' || !body.title.trim()) throw new HttpError(400, 'Title is required');
  if (body.priority !== undefined && !PRIORITIES.includes(body.priority)) throw new HttpError(400, 'Invalid priority');

  const task = new Task({
    userId: req.user.id,
    title: body.title.trim(),
    description: typeof body.description === 'string' ? body.description : '',
    priority: body.priority || 'medium',
    dueDate: parseDate(body.dueDate, 'due date'),
    reminderAt: parseDate(body.reminderAt, 'reminder time'),
  });
  if (body.status) applyStatus(task, body.status);
  await task.save();

  logActivity(req.user.id, 'task_created', {}, task._id);
  sendSuccess(res, task, 201, 'Task created');
};

exports.updateTask = async (req, res) => {
  const task = await Task.findOne({ _id: req.params.id, userId: req.user.id, isDeleted: false });
  if (!task) throw new HttpError(404, 'Task not found');

  const body = pick(req.body, ['title', 'description', 'priority', 'status', 'dueDate', 'reminderAt']);
  if (body.title !== undefined) {
    if (typeof body.title !== 'string' || !body.title.trim()) throw new HttpError(400, 'Title is required');
    task.title = body.title.trim();
  }
  if (body.description !== undefined) task.description = String(body.description);
  if (body.priority !== undefined) {
    if (!PRIORITIES.includes(body.priority)) throw new HttpError(400, 'Invalid priority');
    task.priority = body.priority;
  }
  if (body.dueDate !== undefined) task.dueDate = parseDate(body.dueDate, 'due date');
  if (body.reminderAt !== undefined) {
    task.reminderAt = parseDate(body.reminderAt, 'reminder time');
    task.reminded = false; // new reminder time => allow it to fire again
  }
  const becameDone = body.status !== undefined ? applyStatus(task, body.status) : false;

  await task.save();
  if (becameDone) logActivity(req.user.id, 'task_completed', {}, task._id);
  sendSuccess(res, task, 200, 'Task updated');
};

exports.updateStatus = async (req, res) => {
  const task = await Task.findOne({ _id: req.params.id, userId: req.user.id, isDeleted: false });
  if (!task) throw new HttpError(404, 'Task not found');

  const becameDone = applyStatus(task, req.body.status);
  await task.save();
  if (becameDone) logActivity(req.user.id, 'task_completed', {}, task._id);
  sendSuccess(res, task, 200, 'Status updated');
};

exports.deleteTask = async (req, res) => {
  const task = await Task.findOneAndUpdate({ _id: req.params.id, userId: req.user.id, isDeleted: false }, { isDeleted: true });
  if (!task) throw new HttpError(404, 'Task not found');
  sendSuccess(res, null, 200, 'Task deleted');
};
