# Flashcards

A study app in the style of Quizlet, built with Next.js and set up to deploy on Vercel.

## Features (phase 1: Flashcards)

- **Create sets** by pasting or uploading cards (`.csv`, `.tsv`, `.txt`, `.json`). Works with Quizlet's export format (tab between term and definition, one card per line), spreadsheets, or `term - definition` text.
  - An optional third column sets a **topic** (e.g. `Fractions`). Topics let the app find weak areas.
  - Separate several accepted answers with ` / ` (e.g. `dog / hound`). Text in `(parentheses)` is optional.
- **Flip cards**: the classic flashcard view (click or space to flip, arrow keys to move).
- **Study mode**: the student **types or speaks** each answer (speech uses the browser's Web Speech API in Chrome, Edge or Safari). An optional setting reads questions aloud.
- **Mastery retesting**: a missed card keeps coming back, spaced between other cards, until it has been answered correctly **3 times in a row**. The count is adjustable from 1 to 5.
- **Forgiving answer checking**: case, punctuation, accents, "the/a/an" and number words are ignored. Small typos count as correct but are flagged as spelling slips (Strict mode turns this off). Numbers must match exactly. An "I was right" button covers mis-heard or mis-graded answers.
- **Weak-spot analysis**, per session and across all sessions of a set:
  - weak topics
  - mix-ups (the wrong answer belongs to a different card)
  - spelling slips
  - numbers and dates
  - incomplete long answers
  - skipped answers
  - typing vs speaking accuracy
  - slow recall
  - accuracy dropping late in a session (fatigue)
  - the hardest cards
- **Accountability reports**: add parents, teachers or tutors in Settings. After each session the report can be:
  - emailed automatically (needs the optional Resend setup below)
  - sent through the student's own email app
  - shared as a link to a read-only report page (the report is encoded in the link itself, so nothing is stored on a server)
- **Backup / restore**: data is saved in the browser. You can download a backup file and restore it on another device.

## Run locally

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # unit tests for grading, parsing and analysis
```

## Optional: automatic email

1. Create a free account at [resend.com](https://resend.com) and verify a sending domain.
2. In Vercel → Project → Settings → Environment Variables, add:
   - `RESEND_API_KEY`: your Resend API key
   - `REPORT_FROM_EMAIL`: for example `Flashcards <reports@yourdomain.com>`
3. Redeploy. Settings will then show "Automatic email is on".

## Roadmap

- Phase 2: a "Learn" mode (multiple choice, then written answers, adaptive rounds)
- Accounts and cloud sync, so a parent or teacher can see history across devices
