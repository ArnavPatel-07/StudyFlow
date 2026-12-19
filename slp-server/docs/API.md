# StudyFlow API Reference

Base URL: `http://localhost:5000/api/v1` (production: your Render URL + `/api/v1`)

All endpoints return JSON: `{ "success": true, "message": "", "data": ... }` or
`{ "success": false, "error": { "code": "…", "message": "…" } }`.

**Auth:** send `Authorization: Bearer <JWT>` on every endpoint except those marked *public*. Tokens last 7 days.
**Rate limits:** 600 requests / 15 min per IP overall · 30 / 15 min on `/auth/*` · 15 / min per user on AI endpoints. Exceeding returns `429 RATE_LIMITED`.

## Auth (`/auth`) — public unless noted
| Method | Path | Body | Purpose |
|---|---|---|---|
| POST | `/register` | name, email, password (≥ 6) | Starts sign-up, emails a 6-digit OTP |
| POST | `/verify-otp` | email, otp | Creates the account, returns `{ token, user }`. 5 wrong tries burn the OTP |
| POST | `/resend-otp` | email | New OTP for a pending sign-up |
| POST | `/login` | email, password | Returns `{ token, user }` |
| POST | `/forgot-password` | email | Emails a reset OTP (404 if no such account) |
| POST | `/verify-forgot-otp` | email, otp | Marks the reset OTP as verified |
| POST | `/reset-password` | email, newPassword | Only works after the OTP was verified |
| GET | `/me` 🔒 | – | Current profile incl. live streak |
| PUT | `/profile` 🔒 | name, gender, institution, yearOfStudy, studyGoal, fieldOfStudy | Update profile (whitelisted fields) |

## Notes (`/notes`) 🔒
| Method | Path | Notes |
|---|---|---|
| GET | `/` | Query: `search` (full-text), `subject`, `scope=mine｜shared｜all`, `page`, `limit` (≤ 100). Total in `X-Total-Count` header |
| POST | `/` | title (required), content, subject, tags |
| GET | `/:id` | Owner or member of the group the note is shared to |
| PUT | `/:id` | Owner: title, content, subject, tags. Group members: title, content only. Editing content clears the cached AI summary |
| DELETE | `/:id` | Owner only, soft delete |

## Tasks (`/tasks`) 🔒
| Method | Path | Notes |
|---|---|---|
| GET | `/` | Optional `status` filter |
| POST | `/` | title, description, priority (`low｜medium｜high`), dueDate, reminderAt, status |
| PUT | `/:id` | Any of the above; changing `reminderAt` re-arms the reminder |
| PATCH | `/:id/status` | `todo｜in_progress｜done`; sets/clears `completedAt` |
| DELETE | `/:id` | Soft delete |

## AI (`/ai`) 🔒 — Hugging Face open-source model, rule-based fallback if unavailable
| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/summarize/:id` | – (`?refresh=true` to regenerate) | `{ summary, source: huggingface｜fallback｜cache, model, cached }` |
| POST | `/ask` | noteId, question | `{ answer, model }` — answers using only that note (503 if AI is down) |
| GET | `/recommendations` | – (`?refresh=true`) | `{ recommendations: [{ title, text, action }], source }` — cached 30 min |

## Revision / flashcards (`/revision`) 🔒 — SM-2 spaced repetition
| Method | Path | Body | Purpose |
|---|---|---|---|
| POST | `/generate/:noteId` | count (3–10) | AI turns a note into flashcards (skips duplicates) |
| GET | `/due` | `?limit` | Cards due now + `dueCount`, `totalCards` |
| POST | `/cards/:id/review` | quality 0–5 (Again=1, Hard=3, Good=4, Easy=5) | Reschedules the card; returns `nextReviewInDays` |
| GET | `/cards` | `?subject`, `?noteId` | All cards |
| POST | `/cards` | front, back, subject | Manual card |
| DELETE | `/cards/:id` | – | Delete card |
| GET | `/stats` | – | total, due, new, learning, mature, bySubject |

## Activity (`/activity`) 🔒
| Method | Path | Body | Purpose |
|---|---|---|---|
| POST | `/study-session` | minutes (1–600), subject | Log a finished Pomodoro/study session (updates streak + progress) |
| GET | `/` | `?limit` | Recent activity log |

## Analytics (`/analytics`) 🔒
| Method | Path | Returns |
|---|---|---|
| GET | `/overview` | stats (notes, tasks, completion rate, due cards, streak, study minutes), `days` (7 local dates), per-day notes / tasks / study minutes / reviews |
| GET | `/insights` | productivityScore (0–100) + breakdown, best study hour (from the user's own activity), 24-hour histogram, smart reminders |
| GET | `/progress` | per-subject reviews, accuracy, minutes studied, cards, mastery; weakest subject |

## Study groups (`/groups`) 🔒
| Method | Path | Body | Purpose |
|---|---|---|---|
| POST | `/` | name, description | Create group (you become owner; 6-character join code returned) |
| POST | `/join` | code | Join with a code (owner gets a notification) |
| GET | `/` | – | My groups |
| GET | `/:id` | – | Details + members (members only) |
| POST | `/:id/leave` | – | Leave (owners must delete instead) |
| DELETE | `/:id` | – | Owner deletes; shared notes become private again |
| GET / POST | `/:id/messages` | text | Chat history / REST fallback for sending |
| GET | `/:id/notes` | – | Notes shared into the group |
| POST / DELETE | `/:id/notes/:noteId` | – | Share / unshare one of **your** notes |

## Notifications (`/notifications`) 🔒
| Method | Path | Purpose |
|---|---|---|
| GET | `/` | Latest 30 + `unreadCount` |
| PATCH | `/:id/read` | Mark one read |
| PATCH | `/read-all` | Mark all read |

## Admin (`/admin`) 🔒 role = `admin` (checked against the database on every call)
| Method | Path | Purpose |
|---|---|---|
| GET | `/stats` | Platform totals |
| GET | `/users` | `?search`, `?page`, `?limit` |
| PATCH | `/users/:id/role` | `student｜admin` (not on yourself) |

## Health
`GET /health` — status, database state, which AI model is active.

---

## Real-time (Socket.io)
Connect to the same host: `io(URL, { auth: { token: JWT } })`. Connections without a valid token are rejected with `UNAUTHORIZED`.

**Client → server** (all take an optional ack callback `{ ok, error? }`)
| Event | Payload | Purpose |
|---|---|---|
| `group:join` / `group:leave` | `{ groupId }` | Enter/leave a group room (members only) |
| `group:message` | `{ groupId, text }` | Send chat message (saved + broadcast) |
| `note:join` / `note:leave` | `{ noteId }` | Join live editing of a note you own or that is shared to your group |
| `note:edit` | `{ noteId, title?, content? }` | Broadcast edit; saved after 1 s of quiet (last write wins) |
| `note:typing` | `{ noteId }` | "X is typing…" |

**Server → client**
`notification` · `group:message` · `group:presence` (who is online) · `group:member-joined` · `group:member-left` · `group:note-shared` · `group:deleted` · `note:updated` · `note:presence` · `note:typing`
