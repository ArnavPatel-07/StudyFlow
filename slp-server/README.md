# StudyFlow: Smart AI-Integrated Learning & Productivity Platform (server)

Node.js · Express 5 · MongoDB (Mongoose) · Socket.io · JWT + RBAC · Hugging Face open-source LLMs

## Quick start
```bash
npm install
cp .env.example .env        # then fill in MONGODB_URI, JWT_SECRET (and HF_TOKEN for real AI)
npm run seed                # optional: demo account with data (demo@studyflow.com / Demo@123)
npm run dev                 # http://localhost:5000/health
npm test                    # 28 tests; needs a MongoDB at MONGODB_URI (it uses and then drops that database; use a throwaway one)
```
Without `EMAIL_USER`/`EMAIL_PASS` (development only) the sign-up OTP is printed in the server console.
Without `HF_TOKEN` every AI feature still works through a rule-based fallback; responses say `"source": "fallback"`.

## Features
- **Auth:** email OTP sign-up, JWT, password reset, role-based access (`student`, `admin`), OTP brute-force lockout
- **Notes & tasks:** CRUD, full-text search, soft delete, task reminders (background scheduler → notification)
- **AI (open-source model via Hugging Face):** note summaries, "ask my note" tutor, personalised recommendations, flashcard generation
- **Smart revision:** SM-2 spaced repetition schedules every flashcard
- **Activity & analytics:** streaks, study timer sessions, productivity score, best-study-time detection, per-subject mastery
- **Collaboration (Socket.io):** study groups with join codes, live chat + presence, live co-editing of shared notes, push notifications

## Choosing the AI model
Any chat model served by Hugging Face Inference Providers works. Change `HF_MODEL` in `.env`:
`meta-llama/Llama-3.1-8B-Instruct` (default) · `Qwen/Qwen2.5-7B-Instruct` · `openai/gpt-oss-20b`.
To self-host (e.g. Ollama) set `HF_BASE_URL=http://localhost:11434/v1` and `HF_TOKEN=anything`.

## Security notes
Helmet headers · strict CORS allow-list (`CLIENT_URL`) · bcrypt passwords · hashed OTPs with attempt limits · rate limiting
· body size limit · request bodies whitelisted per route (no mass assignment) · RBAC re-checked against the database · soft deletes.

## Deploy (Render + MongoDB Atlas)
1. Atlas: create a free cluster, a DB user, allow `0.0.0.0/0` (or Render's IPs), copy the connection string.
2. Render → New Web Service → this repo. Build: `npm install` · Start: `npm start`.
3. Environment variables: `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET` (≥ 32 chars), `CLIENT_URL` (your Vercel URL, no trailing slash), `EMAIL_USER`, `EMAIL_PASS`, `HF_TOKEN`, `HF_MODEL`, `APP_TZ_OFFSET_MIN=330`.
4. Check `https://<service>.onrender.com/health`. The free tier sleeps when idle; open `/health` a minute before a demo.

Docs: [API reference](docs/API.md) · [Schema overview](docs/SCHEMA.md)
