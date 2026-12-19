# Database schema overview

StudyFlow uses **MongoDB** (Mongoose). Every user-owned document carries `userId`; every query is scoped by it.

```mermaid
erDiagram
  USER ||--o{ NOTE : writes
  USER ||--o{ TASK : plans
  USER ||--o{ FLASHCARD : reviews
  USER ||--o{ ACTIVITYLOG : generates
  USER ||--o{ STUDYSESSION : logs
  USER ||--o{ LEARNINGPROGRESS : "per subject"
  USER ||--o{ NOTIFICATION : receives
  USER }o--o{ GROUP : "member of"
  GROUP ||--o{ GROUPMESSAGE : has
  GROUP ||--o{ NOTE : "shared notes"
  NOTE ||--o{ FLASHCARD : "generates"
```

| Collection | Key fields | Indexes / notes |
|---|---|---|
| **users** | name, email (unique), password (bcrypt), role (`student｜admin`), streak, longestStreak, lastStreakDate, profile fields | email unique |
| **otps** | email, purpose (`register｜reset`), otpHash (SHA-256), verified, attempts, expiresAt | TTL index: auto-deleted at expiry |
| **notes** | userId, title, content, subject, tags, aiSummary (cache), groupId, isDeleted | text index (title, content); (userId, updatedAt) |
| **tasks** | userId, title, priority, status, dueDate, reminderAt, reminded, completedAt, isDeleted | (userId, status); (reminderAt, reminded) |
| **flashcards** | userId, noteId, subject, front, back, source, **ease, interval, repetitions, lapses, dueDate** (SM-2 state) | (userId, dueDate) |
| **activitylogs** | userId, type, refId, meta, createdAt | (userId, createdAt); TTL 180 days |
| **studysessions** | userId, subject, minutes, startedAt | (userId, startedAt) |
| **learningprogresses** | userId, subject, reviews, correct, studyMinutes, lastStudiedAt | unique (userId, subject) |
| **groups** | name, description, joinCode (unique), ownerId, members[{userId, role, joinedAt}] | (members.userId) |
| **groupmessages** | groupId, userId, userName, text | (groupId, createdAt) |
| **notifications** | userId, type, title, body, link, read | (userId, read, createdAt); TTL 60 days |

## How the smart features use this data
- **Smart revision:** `flashcards` hold the SM-2 state. Each review recomputes `ease`, `interval` and `dueDate`.
- **Study-time reminders:** `activitylogs` are bucketed by local hour; the busiest hour is the student's "best study time". A background job nudges them at that hour if cards are due.
- **Productivity score:** 40 % task completion + 30 % days active this week + 30 % revision volume (re-weighted if the user has no tasks).
- **Mastery per subject:** average of review accuracy and share of "mature" cards (interval ≥ 21 days).
