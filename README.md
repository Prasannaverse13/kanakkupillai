# Kanakkupillai · கணக்குப்பிள்ளை

**Just say it. The book writes itself.**

Kanakkupillai is a voice-first credit ledger for small grocery shop owners. The owner speaks an entry the way they would write it in the paper notebook, in Tamil, English or both mixed. Kanakkupillai writes the entry, reads it back aloud, saves it when the owner says *“சரி”* or *“yes”*, answers questions about who owes what, and prepares a polite WhatsApp reminder for the customer.

*Kanakkupillai* means *accountant* in Tamil.

Built for the **Scaler × Wispr “India Runs on Voice”** hackathon, Kirana Khata track.

**Live demo:** https://kanakkupillai-og1i.onrender.com (full voice mode with OpenAI on. Demo data resets when the server redeploys.)

```bash
docker compose up
# open http://localhost:3000
```

It starts with **no `.env` and no API keys**. An OpenAI key is optional and turns on natural voice, talk mode and photo import.

---

## Contents

1. [The problem](#the-problem)
2. [What it does](#what-it-does)
3. [Quick start](#quick-start)
4. [Configuration](#configuration)
5. [How voice works](#how-voice-works)
6. [Architecture](#architecture)
7. [Integrations](#integrations)
8. [Screens](#screens)
9. [How speech is understood](#how-speech-is-understood)
10. [Dependencies and failure behavior](#dependencies-and-failure-behavior)
11. [API reference](#api-reference)
12. [Data model](#data-model)
13. [Project structure](#project-structure)
14. [Testing and CI](#testing-and-ci)
15. [Privacy and security](#privacy-and-security)
16. [Known limits](#known-limits)
17. [Roadmap](#roadmap)
18. [How it was built](#how-it-was-built)

---

## The problem

- India has roughly **12 to 13 million** neighbourhood grocery shops. Public estimates range from 10 to 20 million.
- Most of them give **credit to regular customers**: take goods now, pay later. That credit lives in a paper notebook.
- UPI machines and soundboxes record money that **comes in**. Nothing records money that is **owed**.
- Ledger apps exist, but they ask a busy shopkeeper to **type in English** with customers waiting. So the notebook wins, entries are missed and dues are forgotten.

Shopkeepers already talk all day. Saying one sentence is faster than writing a line.

## What it does

| Step | The owner | Kanakkupillai |
| --- | --- | --- |
| 1. Speak | *“Ramu ku 200 rupai kadan”* or *“Ramu, 200 rupees on credit”* | Hears it with live words on screen, a chime and a moving orb |
| 2. Read back | listens | Shows and says *“Ramu takes ₹200 on credit. Due goes from ₹500 to ₹700.”* |
| 3. Confirm | says *“சரி”* or *“yes”* | Saves. Every entry can be undone or edited |
| 4. Ask | *“Selvi akka evlo baaki?”* or *“who should I remind?”* | Answers aloud in the owner's language |
| 5. Remind | taps remind | Opens WhatsApp with a polite message in the customer's language |

Also included: **pesu** (a hands-free talk mode), close-the-day and morning-check voice routines, daily and weekly patterns, AI insights, notebook photo import, streaks, reminders, a passcode lock, CSV export and log out. It installs on a phone home screen like an app.

## Quick start

### With Docker (what the judges run)

```bash
git clone https://github.com/Prasannaverse13/kanakkupillai.git
cd kanakkupillai
docker compose up
```

Open **http://localhost:3000**. Sample customers and a week of sales load on first start, so the app never opens empty.

### Without Docker

Needs Node.js 18 or newer.

```bash
npm install
npm start
```

Open **http://localhost:3000**.

### Turn on the full voice mode (optional)

```bash
cp .env.example .env
# put your key after OPENAI_API_KEY=
```

Restart the server. The startup log says what is on:

```
Kanakkupillai on http://localhost:3000
  understanding: openai
  openai voice, speech to text, talk mode, photo import: on
```

### Use it on a phone

Open the address in Safari or Chrome on the same network, then **Share › Add to Home Screen**. It opens full screen like a native app. Browsers only allow the microphone on `localhost` or `https`, so a phone needs an https address such as a tunnel or a hosted copy.

## Configuration

All variables are optional. The app runs fully without any of them.

| Variable | Default | What it does |
| --- | --- | --- |
| `PORT` | `3000` | Port the server listens on |
| `DATA_DIR` | `./data` | Folder for the ledger file |
| `DEMO_SEED` | `true` | Load sample customers and a week of sales on first start |
| `OPENAI_API_KEY` | empty | Turns on OpenAI understanding, talk mode, natural voice, speech to text, photo import and written insights |
| `OPENAI_MODEL` | best available | Chat model for understanding, talk mode, import and insights. Empty tries `gpt-5.4-mini`, then `gpt-4.1-mini`, then `gpt-4o-mini` |
| `OPENAI_BASE_URL` | OpenAI | Any OpenAI compatible endpoint |
| `OPENAI_TTS_MODEL` | best available | Model for the spoken voice. Empty tries `gpt-4o-mini-tts`, then `tts-1` |
| `OPENAI_STT_MODEL` | best available | Model for speech to text. Empty tries `gpt-transcribe`, then `gpt-4o-transcribe`, then `gpt-4o-mini-transcribe` |
| `GEMINI_API_KEY` | empty | Alternative provider for single-entry understanding only |
| `ANTHROPIC_API_KEY` | empty | Alternative provider for single-entry understanding only |

`.env` is read at startup and is ignored by git. Never commit it.

If a model is not available on your key, the app moves to the next one in its list and remembers the one that works. `/health` shows which models are in use.

## How voice works

```mermaid
flowchart LR
    A[Owner speaks] --> B{Speech to text}
    B -->|key set| B1[OpenAI transcribe<br/>MediaRecorder + silence detection]
    B -->|no key| B2[Browser speech engine<br/>Web Speech API]
    B1 --> C[Text]
    B2 --> C
    T[Typed text] --> C
    C --> D{Understand}
    D -->|key set| D1[AI JSON extraction]
    D -->|no key or AI fails| D2[Rules parser<br/>Tamil + English]
    D1 --> E[Entry draft<br/>type · name · amount · item]
    D2 --> E
    E --> F[Read back on screen + aloud]
    F --> G{Owner says}
    G -->|சரி / yes| H[(Save to ledger)]
    G -->|இல்லை / no| A
    H --> I[New balance spoken]
```

While listening, the owner always knows the app is hearing them:

- a two-note **chime** when listening starts, another when it got the words
- an **orb that grows with the live microphone level**
- the **words appear large on screen** as they are spoken
- a status pill: *listening · speak now*, *hearing you…*, *got it*, *thinking…*, *speaking…*
- after silence it says *“i did not hear anything”*, retries twice, then pauses

On phones, sound only works after a tap, so the app wakes one shared audio engine on the first touch. The AI voice, the chimes and the silence detection all use it, which is what makes speaking and listening work on iPhone and Android.

## Architecture

```mermaid
flowchart TB
    subgraph Phone["Phone or laptop browser (installable web app)"]
        UI["UI: ES modules, no build step<br/>tabs · flows · pages · onboarding"]
        V["voice.js<br/>listen · speak · chime · mic level"]
        SW["Service worker<br/>caches the app shell"]
        UI --- V
    end

    subgraph Server["Node.js + Express server (Docker container, port 3000)"]
        API["REST API · server.js"]
        P["Rules parser<br/>parser.js · numbers.js"]
        AI["Optional AI understanding<br/>ai.js"]
        OA["OpenAI client<br/>openai.js"]
        TK["Talk mode with tools<br/>talk.js"]
        R["Spoken replies<br/>replies.js"]
        ST["Ledger store<br/>store.js"]
        API --> P
        API --> AI
        API --> TK
        API --> R
        API --> ST
        AI --> P
        TK --> OA
        AI --> OA
        TK --> ST
    end

    DB[("data/ledger.json<br/>Docker volume")]
    OpenAI["OpenAI API<br/>chat · tools · TTS · STT · vision"]
    WA["WhatsApp<br/>wa.me link"]
    WS["Browser Web Speech API<br/>STT + TTS"]

    UI <-->|JSON over HTTP| API
    V <--> WS
    ST <--> DB
    OA -.->|only with a key| OpenAI
    API -->|reminder link| WA
```

**Design choices**

- **One process, one file.** Express serves both the API and the static app. The ledger is a single JSON file written atomically (write to `.tmp`, then rename). No database server to install.
- **No build step.** The front end is plain ES modules and CSS, so `docker compose up` is fast and the code is easy to read.
- **Keys are optional.** Every AI path has a non-AI fallback. The AI only makes things more natural.
- **Installable web app, not a native app.** It installs from the browser on iPhone and Android with no app store review, and runs from one `docker compose up`.

### A voice entry, end to end

```mermaid
sequenceDiagram
    participant O as Owner
    participant B as Browser
    participant S as Server
    participant AI as OpenAI (optional)
    participant L as Ledger file

    O->>B: taps record, speaks
    B->>B: chime, orb follows mic level, live words
    alt key set
        B->>S: POST /api/transcribe (audio)
        S->>AI: speech to text
        AI-->>S: text
        S-->>B: text
    else no key
        B->>B: Web Speech API gives text
    end
    B->>S: POST /api/understand {text, lang}
    S->>S: rules parser (and AI if set)
    S-->>B: draft entry + read-back line
    B->>O: shows and speaks the read back
    O->>B: says சரி or yes
    B->>S: POST /api/entries
    S->>L: append entry, save
    S-->>B: entry + new balance
    B->>O: speaks the new balance
```

## Integrations

| Integration | Used for | Needs | Without it |
| --- | --- | --- | --- |
| **OpenAI Chat Completions** (`gpt-5.4-mini`, with fallbacks) | Understanding messy speech, talk mode with tool calls, written insights | `OPENAI_API_KEY` | Rules parser and scripted routines |
| **OpenAI function calling** | Talk mode tools: `add_entry`, `get_balance`, `list_dues`, `today_summary`, `make_reminder`, `undo_last` | `OPENAI_API_KEY` | Scripted voice routines |
| **OpenAI text to speech** (`gpt-4o-mini-tts`) | A natural voice for read backs and answers, with a voice picker | `OPENAI_API_KEY` | The phone's own voice |
| **OpenAI speech to text** (`gpt-transcribe`, with fallbacks) | Accurate Tamil, English and mixed transcription. Language is detected, not forced | `OPENAI_API_KEY` | Browser speech engine |
| **OpenAI vision** | Reading entries from a photo of a paper notebook | `OPENAI_API_KEY` | Paste text import |
| **Gemini or Anthropic** | Alternative provider for single-entry understanding | `GEMINI_API_KEY` or `ANTHROPIC_API_KEY` | Rules parser |
| **Web Speech API** | In-browser speech to text and text to speech | A supporting browser | Typing, and text always on screen |
| **MediaRecorder + Web Audio** | Recording for OpenAI, silence detection, live mic level, chimes | Microphone permission | Typing |
| **WhatsApp** (`wa.me` links) | Polite reminders in the customer's language | WhatsApp on the phone | Copy the reminder text |
| **Service worker + web manifest** | Installs to the home screen, caches the app shell | Nothing | Works as a normal web page |
| **Wispr Flow** | Used to build the app by voice (see below) | Not needed to run the app | |

## Screens

The interface follows a calm, voice-first pattern: a dark canvas, one softly glowing card, lowercase type, three round voice controls and a voice animation that moves with the speaker.

| Area | What is there |
| --- | --- |
| **Onboarding** | 3 intro slides, name, shop, goals, language (Tamil or English), reminder time |
| **Today** | Greeting, total due, *type*, *pesu* and *record* buttons, *what can i say?* examples, morning check |
| **Pesu** (talk mode) | Hands-free conversation. Speak entries and questions back to back. Keyboard fallback, voice picker, undo |
| **Record** | One entry with live words, an entry breakdown, a spoken read back and a voice *சரி / yes* to save |
| **Type** | Write an entry, with suggestions: log a credit, a payment, a cash sale, who owes me, today's total, close the day |
| **Explore** | Voice routines (close the day, morning check, chase dues) and short guides on collecting credit politely |
| **Entries** | Week strip, month calendar, day summary card, *hear this day*, entry detail with edit and delete |
| **Customers** | Everyone you give credit to, what they owe, days overdue, search, WhatsApp reminder, mark fully paid |
| **Patterns** | Streak, sales, credit given, received, total due, a 7-day chart and *dive deeper* AI insights |
| **Settings** | Shop, reminders, passcode lock, language, voice, speech to text engine, import, export CSV, erase, feedback, terms, privacy, about, log out |

## How speech is understood

### Rules parser (no key needed)

`src/parser.js` and `src/numbers.js` turn a spoken line into an entry with no AI:

| Spoken | Understood as |
| --- | --- |
| Ramu ku 200 rupai kadan kuduthen | credit · Ramu · ₹200 |
| ராமுவுக்கு இருநூறு கடன் கொடுத்தேன் | credit · ராமு · ₹200 |
| Murugan anna kitta rendu aayiram kadan | credit · Murugan anna · ₹2,000 |
| Selvi akka 300 katti | payment · Selvi akka · ₹300 |
| Kumar paid 500 | payment · Kumar · ₹500 |
| Raju ku irunooru paal kadan | credit · Raju · ₹200 · milk |
| Ramu 200 on credit | credit · Ramu · ₹200 |
| cash sale 150 | sale · ₹150 |
| Kumar anna evlo baaki? | question · balance |
| yaaru ku reminder anuppanum | question · who to remind |
| inniku evlo vikkal | question · today's total |

It handles:

- Tamil script and romanised Tamil (Tanglish), English, and mixes
- number words such as *irunooru* = 200, *rendu aayiram* = 2,000, *two thousand five hundred*, and Tamil digits
- honorifics such as *anna*, *akka* and *amma*
- fuzzy, sound-alike name matching, so *Selvi* and *Selvi akka* find the same customer

### AI understanding (with a key)

`src/ai.js` asks the model for strict JSON (`type`, `name`, `amount`, `item`, `query`, `lang`). If the call fails, times out or returns something invalid, the rules parser's result is used.

### Replies

`src/replies.js` writes every spoken line in Tamil script or English, so the voice reads naturally. Examples: *“ராமு, ₹200 கடன். சரியா?”* or *“Ramu, ₹200 on credit. Correct?”*.

## Dependencies and failure behavior

| Depends on | If it fails | What the owner sees |
| --- | --- | --- |
| OpenAI key (optional) | No key, bad key or no credit | Rules parser takes over. Tamil and English still work |
| OpenAI speech to text | Slow or blocked | Browser speech engine, then typing. The real error is shown on screen |
| Browser speech engine | Silent or unsupported (common in some browsers) | Switches to OpenAI listening, or the type box |
| OpenAI voice | Fails or no key | The phone's own voice reads it. Text is always on screen |
| Microphone | Permission denied | A prompt to allow it. Typing and examples still work |
| Internet | Offline | Screens load from the cache. Saving needs the shop server |
| Setup | Fresh install, no keys | `docker compose up` starts it. Sample data loads first |

## API reference

All endpoints are JSON unless noted.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Liveness check and which AI is on |
| GET | `/api/state` | Profile, summary, customers, last 200 entries, streak, AI status |
| GET | `/api/content` | Guides, routines, prompts and tips |
| POST | `/api/understand` | Text → draft entry or answer, with a read-back line |
| POST | `/api/entries` | Save an entry |
| PATCH | `/api/entries/:id` | Edit an entry |
| DELETE | `/api/entries/:id` | Delete an entry |
| GET | `/api/customers/:id` | One customer with history |
| PATCH | `/api/customers/:id` | Edit a customer (name, phone) |
| POST | `/api/customers/:id/reminder` | WhatsApp reminder text and `wa.me` link |
| GET | `/api/summary` | Today's totals and total due |
| GET | `/api/day?date=` | Entries on one day |
| GET | `/api/streak` | Days in a row with entries |
| POST | `/api/talk` | One talk mode turn (AI with tools, or a scripted routine) |
| POST | `/api/tts` | Text → speech audio. `501` when no key is set |
| POST | `/api/transcribe` | Raw audio body → text |
| GET | `/api/insights` | Patterns written from the shop's own book |
| POST | `/api/import/detect` | Pasted text or a photo → entries to review |
| POST | `/api/import/commit` | Save the reviewed entries |
| GET | `/api/export.csv` | Download every entry as CSV |
| POST | `/api/profile` | Update name, shop, language, voice, reminders and so on |
| POST | `/api/passcode` | Set or clear the passcode |
| POST | `/api/unlock` | Check the passcode |
| POST | `/api/feedback` | Save feedback |
| POST | `/api/erase` | Delete every entry and customer |
| POST | `/api/reset` | Reset with or without sample data |

## Data model

Everything lives in `data/ledger.json`, which is a Docker volume in compose.

```json
{
  "profile": {
    "name": "Prasanna", "shop": "Murugan Stores", "lang": "ta", "onboarded": true,
    "goals": [], "reminders": { "evening": { "on": true, "time": "21:00" } },
    "voice": "coral", "speechEngine": "auto", "passcodeHash": null
  },
  "customers": {
    "a1b2c3": { "id": "a1b2c3", "name": "Ramu", "phone": "919800000001", "createdAt": 1764300000000 }
  },
  "entries": [
    { "id": "d4e5f6", "type": "credit", "customerId": "a1b2c3", "amount": 200,
      "item": "milk", "ts": 1764310000000, "raw": "Ramu ku 200 paal kadan", "source": "voice" }
  ],
  "feedback": []
}
```

- `type` is `credit` (goods given now, paid later), `payment` (customer paid back) or `sale` (cash or UPI, no customer).
- A customer's balance is credit minus payments, worked out from entries, so it can never drift.
- The passcode is stored only as a SHA-256 hash.

## Project structure

```
kanakkupillai/
├── docker-compose.yml        port 3000, data volume, optional env passthrough
├── Dockerfile                node:20-alpine, non-root user, health check
├── .env.example              every variable, all optional
├── package.json              one runtime dependency: express
├── src/
│   ├── server.js             Express API + static app, loads .env
│   ├── store.js              JSON ledger, balances, streaks, insights, import, export
│   ├── parser.js             keyless Tamil / English ledger parser
│   ├── numbers.js            spoken number words → integers
│   ├── replies.js            spoken replies in Tamil and English
│   ├── ai.js                 optional AI understanding with fallback
│   ├── openai.js             chat, TTS, STT, vision import, insights
│   ├── talk.js               pesu talk mode: AI tools or scripted routines
│   └── content.js            guides, routines, prompts, tips
├── public/
│   ├── index.html            app shell and tab bar
│   ├── styles.css            the whole look and motion
│   ├── sw.js                 service worker
│   ├── manifest.webmanifest  home screen install
│   ├── icons/                app icons
│   └── js/
│       ├── main.js           boot, lock, onboarding, reminder clock
│       ├── core.js           state, helpers, icons, overlays, sheets
│       ├── tabs.js           today, explore, entries, customers, patterns
│       ├── flows.js          pesu, record, confirm, type, answers
│       ├── pages.js          settings, passcode, import, customer, entry, streak
│       ├── onboard.js        onboarding flow
│       └── voice.js          listening, speaking, chime, mic level
├── test/parser.test.js       speech parsing tests
└── .github/workflows/docker-check.yml
```

## Testing and CI

```bash
npm test
# 15/15 speech cases pass, number words ok
```

`.github/workflows/docker-check.yml` runs on every push. It:

1. deletes any `.env`, because judges have none
2. runs the parser tests
3. runs `docker compose up -d --build`
4. waits for `/health` on port 3000
5. checks that the main screen loads, `/api/state` reports the built-in rules, and *“Ramu ku 200 kadan”* parses to ₹200

## Privacy and security

- The ledger stays in one file on the shop's own server. Nothing is sent anywhere unless an AI key is set.
- With a key, only the spoken or typed text, the audio clip or the notebook photo is sent to the AI provider, to understand it.
- No API keys are stored in the repo. `.env` is ignored by git.
- The passcode lock stores a hash, not the code.
- Customer phone numbers are used only to open a WhatsApp reminder that the owner sends themselves.

## Known limits

- One shop per server. There are no user accounts. *Log out* returns to the welcome screen, or locks the app when a passcode is set. The book stays saved.
- Saving needs the server to be reachable. Offline entries are not queued yet.
- Phones need `https` for the microphone, which `localhost` on a laptop does not need.
- The browser speech engine quality depends on the browser. With a key, OpenAI speech to text is used instead.

## Roadmap

- **Weeks 1 to 2:** 10 shops in Chennai. Sit with each owner and fix what the parser misses.
- **Weeks 3 to 6:** 100 shops by referral. Each WhatsApp reminder carries the app to the next shop.
- **After that:** more languages (Telugu, Kannada, Malayalam), UPI pay links inside reminders, an offline queue, and a simple monthly plan once it saves real money.

These are targets, not results.

## How it was built

Built solo by **Prasanna** in Chennai. The app was built by speaking to Claude through **Wispr Flow**: hold a key, talk, and the words become code requests. The same habit, speaking instead of typing, is what Kanakkupillai gives the shopkeeper.

## License

MIT
