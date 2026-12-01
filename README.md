# Flashcards

A study app in the style of Quizlet, built with Next.js and set up to deploy on Vercel.

## Features

### Accounts and cloud storage
- **Student** and **parent/teacher** accounts. Everything is stored in a Postgres database, so it works on any device.
- A student shares their **link code** (Settings). A parent or teacher enters it to see the student's sets, every study session, reports and weak spots. A parent or teacher can follow several students.
- Parents and teachers can create sets for a linked student.
- Sets saved in a browser before accounts existed can be imported with one click.

### Studying
- **Create sets** by pasting or uploading cards (`.csv`, `.tsv`, `.txt`, `.json`). Quizlet exports work as is. An optional third column sets a **topic**. Separate several accepted answers with ` / `.
- **Flashcards**: classic flip cards.
- **Learn**: cards are learned in small rounds. A new card starts as multiple choice, then the student writes it (types or says it). Choices can be picked by clicking, with keys 1–4, or by saying the answer.
- **Test yourself**: every card is a written (typed or spoken) answer.
- **Answer with**: the definition, the term ("write the term"), or a mix of both.
- **Mastery rule**: a missed card keeps coming back until it is answered correctly **3 times in a row** (adjustable from 1 to 5).
- **Forgiving answer checking**: ignores case, punctuation, accents and "the/a/an". Small typos count as correct but are flagged as spelling slips (Strict mode turns this off). Numbers must match exactly. An "I was right" button covers mis-heard answers.

### Weak spots and reports
- Each session is analysed for:
  - weak topics
  - mix-ups between cards
  - spelling
  - numbers and dates
  - incomplete long answers
  - skipped answers
  - typing vs speaking
  - slow recall
  - fatigue
  - the hardest cards
- Reports can be emailed or shared as a read-only link. Linked parents and teachers see them in their account automatically.

### Progress API (for Claude or other tools)
A parent, teacher or student creates a key in the app: Student page → "Let Claude see … progress". Send it as `Authorization: Bearer fck_...`.

| Method | Path | What it does |
|---|---|---|
| GET | `/api/v1/summary` | Weak spots, weak cards, topic scores and trends per set (`?set=<id>`, `?days=30`) |
| GET | `/api/v1/sets` | All sets with cards |
| GET | `/api/v1/sessions` | Raw sessions with every answer (`?set=<id>&limit=20`) |
| POST | `/api/v1/sets` | Add a practice set `{title, description, cards:[{term, definition, category}]}` (key must allow adding sets) |
| GET | `/api/v1/activity` | Everything that happened: logins, flashcards viewed, sessions, set changes (`?since=<ISO>`) |
| GET | `/api/v1/notes` | Claude's coach notes; the newest note's `reviewedThrough` marks which sessions were reviewed |
| POST | `/api/v1/notes` | Add a coach note `{title, body, setId?, practiceSetId?, reviewedThrough?}` (shown to the student and parents/teachers) |

`/api/v1/sessions` also accepts `?since=<ISO>` to get only sessions with new answers.

### Everything is saved
- Every answer is saved the moment it is given, including sessions he leaves early.
- The activity log records logins, flashcard viewing (cards seen, flips, time), sessions started and finished, set changes, settings changes and reports sent.
- Deleting a set hides it but keeps the set and all its history.

## Setup on Vercel
1. Vercel → this project → **Storage** → **Create Database** → **Neon (Postgres)** → connect it to the project. This adds `DATABASE_URL`.
2. Redeploy. Tables are created automatically on first use.
3. Optional automatic email: add `RESEND_API_KEY` and `REPORT_FROM_EMAIL` (see below).

## Run locally

```bash
npm install
DATABASE_URL=postgres://user:pass@localhost:5432/flashcards npm run dev     # http://localhost:3000
npm test        # unit tests for grading, parsing and analysis
```

## Optional: automatic email

1. Create a free account at [resend.com](https://resend.com) and verify a sending domain.
2. In Vercel → Project → Settings → Environment Variables, add:
   - `RESEND_API_KEY`: your Resend API key
   - `REPORT_FROM_EMAIL`: for example `Flashcards <reports@yourdomain.com>`
3. Redeploy. Settings will then show "Automatic email is on".

