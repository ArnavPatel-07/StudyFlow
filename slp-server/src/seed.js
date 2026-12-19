// Creates a demo account full of realistic data, so the app (and your screenshots) never look empty.
//   npm run seed        -> demo@studyflow.com / Demo@123
require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('./modules/auth/User');
const Note = require('./modules/notes/Note');
const Task = require('./modules/tasks/Task');
const Flashcard = require('./modules/revision/Flashcard');
const ActivityLog = require('./modules/activity/ActivityLog');
const StudySession = require('./modules/activity/StudySession');
const LearningProgress = require('./modules/analytics/LearningProgress');
const Group = require('./modules/groups/Group');
const GroupMessage = require('./modules/groups/GroupMessage');
const Notification = require('./modules/notifications/Notification');
const { startOfLocalDay, addDays } = require('./utils/time');

const DEMO = { name: 'Arnav Patel', email: 'demo@studyflow.com', password: 'Demo@123' };
const MATE = { name: 'Priya Sharma', email: 'priya@studyflow.com', password: 'Demo@123' };

const NOTES = [
  { subject: 'Machine Learning', title: 'Supervised vs Unsupervised Learning', content:
    'Supervised learning is a type of machine learning where the model learns from labelled examples. Classification and regression are the two main supervised tasks. Unsupervised learning is learning patterns from data without labels. Clustering and dimensionality reduction are common unsupervised tasks. Overfitting is when a model memorises the training data and performs poorly on new data. Cross-validation: a technique that splits data into folds to estimate how well a model generalises. Regularization is a method that penalises model complexity to reduce overfitting.' },
  { subject: 'Biology', title: 'Photosynthesis Basics', content:
    'Photosynthesis is the process plants use to convert light energy into chemical energy stored as glucose. Chlorophyll is the green pigment that absorbs sunlight, mainly red and blue wavelengths. The light-dependent reactions happen in the thylakoid membranes and produce ATP and NADPH. The Calvin cycle uses ATP and NADPH to fix carbon dioxide into sugar in the stroma. Stomata are tiny pores on leaves that let carbon dioxide in and oxygen out.' },
  { subject: 'Physics', title: "Newton's Laws of Motion", content:
    "Inertia is the tendency of an object to resist changes in its state of motion. Newton's first law states that an object stays at rest or in uniform motion unless acted on by a net force. Newton's second law says that force equals mass times acceleration. Newton's third law says that every action has an equal and opposite reaction. Momentum is the product of mass and velocity and is conserved in closed systems." },
  { subject: 'Math', title: 'Calculus: Derivatives', content:
    'A derivative is the rate at which a function changes with respect to its input variable. The power rule says that the derivative of x to the n is n times x to the n minus one. The chain rule is used to differentiate composite functions. A critical point is where the derivative is zero or undefined, and it may be a maximum, minimum or inflection point.' },
  { subject: 'History', title: 'Causes of World War I', content:
    'Militarism, alliances, imperialism and nationalism are often listed as the long-term causes of the First World War. The assassination of Archduke Franz Ferdinand in 1914 triggered the crisis. The alliance system meant that a local conflict quickly pulled in the major powers of Europe.' },
];

const CARDS = [
  ['Machine Learning', 'What is overfitting?', 'When a model memorises training data and performs poorly on unseen data.', 3, 21],
  ['Machine Learning', 'What is cross-validation?', 'Splitting data into folds to estimate how well a model generalises.', 2, 6],
  ['Machine Learning', 'Name two supervised learning tasks.', 'Classification and regression.', 4, 45],
  ['Machine Learning', 'What does regularization do?', 'Penalises model complexity to reduce overfitting.', 0, 0],
  ['Biology', 'Where do the light-dependent reactions occur?', 'In the thylakoid membranes of the chloroplast.', 2, 6],
  ['Biology', 'What does the Calvin cycle produce?', 'Sugar, by fixing carbon dioxide using ATP and NADPH.', 1, 1],
  ['Biology', 'What are stomata?', 'Tiny leaf pores that let CO2 in and O2 out.', 0, 0],
  ['Physics', "State Newton's second law.", 'Force equals mass times acceleration (F = ma).', 3, 16],
  ['Physics', 'What is momentum?', 'The product of mass and velocity; conserved in closed systems.', 1, 1],
  ['Math', 'State the power rule.', 'd/dx of x^n is n * x^(n-1).', 2, 6],
  ['Math', 'When is the chain rule used?', 'To differentiate composite functions.', 0, 0],
  ['History', 'What triggered World War I in 1914?', "The assassination of Archduke Franz Ferdinand.", 1, 1],
];

const TASKS = [
  ['Finish ML assignment 3', 'high', 'in_progress', 1, null],
  ['Revise photosynthesis notes', 'medium', 'todo', 0, null],
  ['Submit physics lab report', 'high', 'todo', -1, null],           // overdue
  ['Read chapter 5: Calculus', 'low', 'todo', 3, null],
  ['Prepare group study agenda', 'medium', 'todo', 2, 1],
  ['Complete history essay outline', 'medium', 'done', -2, null],
  ['Solve 20 derivative problems', 'high', 'done', -1, null],
  ['Watch lecture: Neural networks', 'low', 'done', -3, null],
];

async function main() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set');
  await mongoose.connect(process.env.MONGODB_URI);

  const old = await User.find({ email: { $in: [DEMO.email, MATE.email] } }).select('_id');
  const oldIds = old.map((u) => u._id);
  const oldGroups = await Group.find({ ownerId: { $in: oldIds } }).select('_id');
  await Promise.all([
    Note.deleteMany({ userId: { $in: oldIds } }), Task.deleteMany({ userId: { $in: oldIds } }),
    Flashcard.deleteMany({ userId: { $in: oldIds } }), ActivityLog.deleteMany({ userId: { $in: oldIds } }),
    StudySession.deleteMany({ userId: { $in: oldIds } }), LearningProgress.deleteMany({ userId: { $in: oldIds } }),
    Notification.deleteMany({ userId: { $in: oldIds } }), Group.deleteMany({ _id: { $in: oldGroups.map((g) => g._id) } }),
    GroupMessage.deleteMany({ groupId: { $in: oldGroups.map((g) => g._id) } }), User.deleteMany({ _id: { $in: oldIds } }),
  ]);

  const now = new Date();
  const today = startOfLocalDay(now);
  const at = (daysAgo, hour, min = 0) => new Date(addDays(today, -daysAgo).getTime() + (hour * 60 + min) * 60000);

  const pw = await bcrypt.hash(DEMO.password, 10);
  const me = await User.create({ ...DEMO, password: pw, institution: 'UPES', yearOfStudy: '3rd_year', fieldOfStudy: 'computer_science', studyGoal: 'improve_grades', streak: 6, longestStreak: 9, lastStreakDate: now });
  const mate = await User.create({ ...MATE, password: pw, institution: 'UPES', yearOfStudy: '3rd_year', fieldOfStudy: 'computer_science' });

  const notes = await Note.insertMany(NOTES.map((n, i) => ({ ...n, userId: me._id, tags: [n.subject.toLowerCase()], createdAt: at(6 - i, 19), updatedAt: at(5 - i, 19) })));
  await Task.insertMany(TASKS.map(([title, priority, status, dueOffset, remind]) => ({
    userId: me._id, title, priority, status, dueDate: addDays(today, dueOffset),
    completedAt: status === 'done' ? at(-dueOffset > 0 ? -dueOffset : 1, 18) : null,
    reminderAt: remind ? addDays(now, remind) : null,
  })));
  await Flashcard.insertMany(CARDS.map(([subject, front, back, reps, interval], i) => ({
    userId: me._id, noteId: notes.find((n) => n.subject === subject)?._id, subject, front, back, source: 'ai',
    repetitions: reps, interval, ease: 2.5 + (reps ? 0.05 * reps : 0), lapses: reps === 1 && i % 3 === 0 ? 1 : 0,
    dueDate: reps === 0 ? now : (i % 2 === 0 ? addDays(now, -1) : addDays(now, interval || 1)), // mix of due and upcoming
    lastReviewedAt: reps ? addDays(now, -interval || -1) : null,
  })));

  // A week of activity with a clear evening peak (7-8 PM), so the "best study time" insight is real
  const logs = []; const sessions = [];
  const hours = [19, 19, 20, 19, 7, 21, 19];
  const subjects = ['Machine Learning', 'Biology', 'Physics', 'Math', 'Machine Learning', 'History', 'Biology'];
  for (let d = 6; d >= 0; d--) {
    const h = hours[6 - d];
    const n = 3 + ((d * 7) % 4);
    for (let k = 0; k < n; k++) logs.push({ userId: me._id, type: ['card_reviewed', 'note_updated', 'card_reviewed', 'task_completed'][k % 4], createdAt: at(d, h, k * 7), meta: {} });
    sessions.push({ userId: me._id, subject: subjects[6 - d], minutes: [25, 50, 30, 45, 25, 60, 40][6 - d], startedAt: at(d, h, 30) });
    logs.push({ userId: me._id, type: 'study_session', createdAt: at(d, h, 30), meta: { minutes: sessions.at(-1).minutes } });
  }
  await ActivityLog.insertMany(logs);
  await StudySession.insertMany(sessions);
  await LearningProgress.insertMany([
    { userId: me._id, subject: 'Machine Learning', reviews: 24, correct: 20, studyMinutes: 95, lastStudiedAt: now },
    { userId: me._id, subject: 'Biology', reviews: 15, correct: 9, studyMinutes: 90, lastStudiedAt: now },
    { userId: me._id, subject: 'Physics', reviews: 12, correct: 10, studyMinutes: 30, lastStudiedAt: now },
    { userId: me._id, subject: 'Math', reviews: 10, correct: 6, studyMinutes: 45, lastStudiedAt: now },
    { userId: me._id, subject: 'History', reviews: 6, correct: 5, studyMinutes: 60, lastStudiedAt: now },
  ]);

  const group = await Group.create({ name: 'CSE Exam Prep', description: 'ML + Math revision group', joinCode: 'STUDY7', ownerId: me._id,
    members: [{ userId: me._id, role: 'owner' }, { userId: mate._id, role: 'member' }] });
  await Note.updateOne({ _id: notes[0]._id }, { groupId: group._id });
  await GroupMessage.insertMany([
    { groupId: group._id, userId: mate._id, userName: mate.name, text: 'Hey! Did you finish the ML notes?', createdAt: at(0, 17, 0) },
    { groupId: group._id, userId: me._id, userName: me.name, text: 'Yes, I shared them with the group. Check "Supervised vs Unsupervised".', createdAt: at(0, 17, 4) },
    { groupId: group._id, userId: mate._id, userName: mate.name, text: 'Perfect, quiz each other tonight at 8?', createdAt: at(0, 17, 6) },
  ]);
  await Notification.insertMany([
    { userId: me._id, type: 'task_reminder', title: 'Task reminder', body: 'Submit physics lab report', link: '/tasks' },
    { userId: me._id, type: 'group_joined', title: 'New member', body: 'Priya Sharma joined "CSE Exam Prep"', link: '/groups' },
  ]);

  console.log('\nDemo data ready.');
  console.log(`  Login:      ${DEMO.email} / ${DEMO.password}`);
  console.log(`  Classmate:  ${MATE.email} / ${MATE.password}   (use a second browser to test live chat)`);
  console.log(`  Group code: ${group.joinCode}\n`);
  await mongoose.disconnect();
}

main().catch(async (e) => { console.error('Seed failed:', e.message); await mongoose.disconnect(); process.exit(1); });
