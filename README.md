# VoiceUp

**Practise real conversations out loud.** Talk to an AI persona using your voice. They reply in their own voice, push back like a real person, and score how you spoke when you finish.

You might rehearse a job interview, calm down an angry customer, negotiate a salary or chat with a stranger at a party. VoiceUp tracks your speaking pace, filler words and pauses over time. You bring your own API key; there are no accounts and no database of users.

![Home](docs/screenshots/01-home.png)

---

## Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
  - [System overview](#system-overview)
  - [Lifecycle of one spoken turn](#lifecycle-of-one-spoken-turn)
  - [Where data lives](#where-data-lives)
  - [Speech pipeline details](#speech-pipeline-details)
  - [AI providers](#ai-providers)
  - [Scoring](#scoring)
  - [Avatars and portraits](#avatars-and-portraits)
- [Project structure](#project-structure)
- [API reference](#api-reference)
- [Getting started](#getting-started)
- [Deployment (Netlify)](#deployment-netlify)
- [Privacy and security](#privacy-and-security)
- [Browser support](#browser-support)
- [Credits](#credits)

---

## Features

| | |
|---|---|
| 🎙️ **Voice-first sessions** | Tap to talk, or hold; the Space bar works too. A live waveform follows your mic, and you can interrupt the persona mid-sentence. Phones get haptic feedback where supported. |
| 🧑‍🎤 **10 personas** | Each has their own accent, voice, scenario and a shōnen-style personality type, from the "loud never-give-up underdog" to the "cool, calculating rival". |
| 🎭 **Three practice styles** | **Improv** is an unscripted conversation. **Alter Ego** has you practise as a more confident version of yourself, scored on traits you pick. **Script** lets you rehearse your lines from a PDF or pasted scene while the AI reads every other part. |
| 📊 **Instant results** | A grade, plain-language stats (pace, fillers, pauses), a score breakdown, and highlight / to-work-on moments quoted from your own words. |
| 📈 **Progress dashboard** | Trend charts with a table view, XP and levels, a daily streak, who you've practised with, and a suggestion for who to try next. |
| 🧑‍🎨 **Avatar that levels up** | Your avatar's expression, accessories and frame evolve across 5 levels. You choose the hairstyle, hair colour and skin tone. |
| 🖌️ **Optional AI portraits** | With an OpenAI key, personas and your avatar are painted as original anime-style portraits. Without one, the built-in illustrations are used. |
| 🔊 **Optional natural voices** | An ElevenLabs key gives each persona a realistic voice. Without one, the browser's free voices are used, matched to each persona's accent and gender. |

## Screenshots

| Pick who to talk to | In a session |
|---|---|
| ![Personas](docs/screenshots/02-personas.png) | ![Session](docs/screenshots/03-session-listening.png) |
| **Results** | **Progress** |
| ![Results](docs/screenshots/04-results.png) | ![Progress](docs/screenshots/05-progress.png) |
| **Avatar that grows with you** | **Script mode** |
| ![Avatar studio](docs/screenshots/06-avatar-studio.png) | ![Script](docs/screenshots/07-script.png) |
| **Settings: bring your own keys** | **Mobile** |
| ![Settings](docs/screenshots/08-settings.png) | <img src="docs/screenshots/09-mobile-session.png" width="300" alt="Mobile session" /> |

---

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js 15** (App Router), **React 19**, **TypeScript** | One codebase holds the UI and the thin server routes. Routes run on the Node runtime. |
| Styling | **Tailwind CSS 3** with custom CSS animations | Glass cards, gradient orb, waveform and sheet/dialog motion. All of it respects `prefers-reduced-motion`. |
| Client state | **Zustand 5** + `persist` | Keys, XP, streak, history and avatar look live in `localStorage`. There's no sign-up. |
| Session state | **Upstash Redis** (REST) | Short-lived conversation memory for each session, with a 2-hour TTL. It works with serverless functions. |
| LLM | **Groq** `openai/gpt-oss-120b` (default) · OpenAI `gpt-4o-mini` · Anthropic | Picked from the user's key prefix. Groq is free and fast. |
| Speech-to-text | **Groq Whisper** `whisper-large-v3` · OpenAI `whisper-1` | `verbose_json` gives the real speech duration, which makes the WPM accurate. |
| Text-to-speech | **Web Speech API** (free) · **ElevenLabs** `eleven_flash_v2_5` (optional) | Browser voices are chosen by accent *and* gender. ElevenLabs is proxied so the browser never calls it directly. |
| Audio capture | `MediaRecorder` + `AnalyserNode` | Records Opus/WebM or MP4 depending on the browser, and meters the mic level live for the waveform. |
| Avatars | **DiceBear** `lorelei` (CC0), generated in the browser as SVG | No network, no hosting, and deterministic. |
| Portraits (optional) | OpenAI `gpt-image-1`, falling back to `dall-e-3`, called from the browser | Shrunk to 320px WebP and cached in **IndexedDB**. |
| PDF scripts | **unpdf** | Extracts text from uploaded scripts on the server. |
| Validation | **zod** | Checks request bodies on the API routes. |
| Hosting | **Netlify** + `@netlify/plugin-nextjs` | Security headers and CSP are set in `netlify.toml`. |

---

## Architecture

VoiceUp is a **single-page app** with very little on the server. The browser owns the user's keys, progress and the voice loop. The Next.js API routes are thin, stateless proxies: they forward the user's key to the AI provider and keep one conversation's short-term memory in Redis.

### System overview

```mermaid
flowchart LR
  subgraph Browser["Browser (Next.js client)"]
    UI["Screens<br/>Home · Session · Progress · Settings · Script"]
    Pipe["useVoicePipeline<br/>MediaRecorder · mic meter · SSE reader · TTS"]
    Store[("Zustand + localStorage<br/>keys · XP · streak · history · avatar look")]
    IDB[("IndexedDB<br/>AI portraits")]
    WS["Web Speech API<br/>(free voices)"]
  end

  subgraph Server["Next.js API routes (Node, serverless)"]
    Sessions["/api/sessions"]
    Transcribe["/api/transcribe"]
    Converse["/api/converse (SSE)"]
    TTS["/api/tts"]
    Misc["/api/scenarios · /api/scripts<br/>/api/alter-egos · /api/keys/verify"]
  end

  Redis[("Upstash Redis<br/>session memory, 2h TTL")]
  Groq["Groq<br/>LLM + Whisper"]
  OpenAI["OpenAI<br/>LLM · Whisper · Images"]
  Anthropic["Anthropic<br/>LLM"]
  Eleven["ElevenLabs<br/>TTS"]

  UI --> Pipe
  UI <--> Store
  UI <--> IDB
  Pipe --> WS
  Pipe -->|audio + x-api-key| Transcribe
  Pipe -->|transcript + metrics| Converse
  Pipe -->|text + x-elevenlabs-key| TTS
  UI --> Sessions
  UI --> Misc

  Sessions <--> Redis
  Converse <--> Redis
  Transcribe --> Groq
  Transcribe --> OpenAI
  Converse --> Groq
  Converse --> OpenAI
  Converse --> Anthropic
  TTS --> Eleven
  UI -.->|"optional, direct (CORS)"| OpenAI
```

**Key design decisions**

- **Bring your own key (BYOK).** Each request carries the user's key in a header (`x-api-key` or `x-elevenlabs-key`). The server forwards it to the provider and never stores it, so hosting stays cheap and there are no accounts to manage.
- **Progress stays in the browser.** History, XP, streak and avatar live in `localStorage`, and that's enough for a personal practice tool.
- **Redis holds only short-lived conversation state.** It keeps the conversation history for the LLM, turn metrics for scoring, and script position. Everything expires after 2 hours and is deleted when the session ends.
- **Streaming replies.** `/api/converse` streams tokens over server-sent events, so the UI can show "thinking" without waiting. Errors come back as an `{error}` event in the stream instead of a broken connection.
- **Script mode skips the LLM.** In Script mode the "persona" reads the next lines from the script itself. It's fast and free, and it never goes off-script.

### Lifecycle of one spoken turn

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant B as Browser (useVoicePipeline)
  participant T as /api/transcribe
  participant C as /api/converse
  participant R as Redis
  participant L as LLM (Groq/OpenAI/Anthropic)
  participant V as Voice (Web Speech / ElevenLabs)

  U->>B: Tap (or hold) the mic
  B->>B: MediaRecorder starts · waveform follows mic level
  U->>B: Tap again (or release)
  B->>T: POST audio blob + x-api-key
  T->>T: Sniff real format from magic bytes, rename file
  T->>L: Whisper (verbose_json)
  L-->>T: text + speech duration
  T-->>B: { text, duration_ms }
  B->>B: Count fillers · WPM from real duration · pause before speaking
  B->>C: POST transcript + metrics + session_id
  C->>R: Append turn metrics + history
  C->>L: System prompt (persona, personality, scenario, traits) + history
  L-->>C: Token stream
  C-->>B: SSE tokens … final event
  C->>R: Append AI reply to history
  B->>V: Speak reply in the persona's voice
  V-->>U: 🔊
```

When the user taps **End**, the browser sends `DELETE /api/sessions`. The server scores every stored turn, returns the results, and deletes the session's Redis keys. The results panel then slides up over the conversation. There's no separate "results page" to navigate to.

### Where data lives

| Data | Location | Lifetime |
|---|---|---|
| API keys (Groq / OpenAI / Anthropic, ElevenLabs) | `localStorage` (Zustand persist) | Until the user removes them |
| XP, level, streak, session history (last 300), avatar look | `localStorage` | Until "Reset progress" or clearing browser data |
| AI-painted portraits (~20 KB each) | IndexedDB `voiceup/portraits` | Until "Use built-in avatars" or clearing browser data |
| Conversation history, turn metrics, script and cursor | Redis `session:{id}:meta \| turns \| history \| script \| cursor` | 2-hour TTL; deleted when the session ends |
| Audio recordings | Memory only; forwarded once to the speech-to-text provider | Never stored |

### Speech pipeline details

Lives in `hooks/useVoicePipeline.ts` and `components/ui/TalkControl.tsx`.

- **Tap or hold.** A press under 350 ms latches the mic on until the next tap. A longer press records until release. Both work for the button and for the Space bar.
- **Robust recording:**
  - Each `MediaRecorder` keeps its own chunk list, and a start/release guard prevents headerless WebM blobs when the user taps quickly.
  - Recordings under 400 ms are rejected before upload.
  - The server identifies the real container (WebM, MP4, Ogg, WAV, FLAC, MP3) from its magic bytes, so the upload never has the wrong file extension.
- **Live meter.** An `AnalyserNode` writes the RMS level into a ref. The waveform and orb read it in `requestAnimationFrame` without React re-renders.
- **Voices:**
  - `pickVoice()` chooses a browser voice by accent and gender. Browsers don't report a voice's gender, so it's inferred from known voice names, and it never falls back to the wrong gender if a right one exists.
  - With an ElevenLabs key, `/api/tts` chooses a voice from the user's account by matching its labels.
- **Barge-in.** Tapping while the persona is speaking cancels their speech and starts recording.

### AI providers

`lib/providers/factory.ts` picks the provider from the key prefix:

| Prefix | LLM | Speech-to-text |
|---|---|---|
| `gsk_` | Groq `openai/gpt-oss-120b`, with `reasoning_effort: low` (override with `GROQ_LLM_MODEL`) | Groq `whisper-large-v3` |
| `sk-` | OpenAI `gpt-4o-mini` | OpenAI `whisper-1` |
| `sk-ant-` | Anthropic | ✗ (needs a Groq or OpenAI key for voice) |

The system prompt is built in `lib/prompt.ts`. It combines the persona's name, situation, scenario brief, personality and opening line, plus the user's chosen Alter Ego traits. Every persona must reply in English, keep replies short and spoken, and never use emoji or stage directions.

### Scoring

`lib/scoring.ts` scores each trait from 0 to 100 using simple rules, without an LLM. That keeps results instant, free and explainable.

| Trait | Rule |
|---|---|
| Speaking pace | 120–160 WPM scores 100, falling to 0 at 60 WPM outside that range |
| Filler-free speech | 0 fillers per turn scores 100; 3 or more per turn scores 0 |
| Comfort with silence | An average pause of 2 s or more before speaking scores 100 |
| Follow-up questions | Asking a question in half or more of your turns scores 100 |
| Conciseness | 40 words per turn or fewer scores 100; 120 or more scores 0 |
| Opening confidence | Your first line loses 25 points per filler and 30 if it's under 4 words |
| Script accuracy | Word-level match (LCS F1, with contractions expanded) against the expected line |

- **Which traits count:** Improv uses pace, fillers and silence. Alter Ego uses the traits the user chose. Script mode uses script accuracy (counted twice) plus fillers and pace.
- **Grades:** S ≥ 90 · A ≥ 80 · B ≥ 70 · C ≥ 60 · D ≥ 50 · F.
- **XP:** `50 + score × 0.45`.
- **Levels:** Wallflower (0) → Small Talker (500) → Conversationalist (1,500) → Smooth Talker (3,500) → Silver Tongue (7,000).

### Avatars and portraits

- **Personas.** Each persona has a hand-tuned DiceBear `lorelei` look (hair, colours, eyes, mouth), drawn as an SVG data URI in the browser (`lib/avatars.ts`).
- **The user.** The user picks hairstyle, hair colour and skin tone. Their level sets the expression, accessories (earring, shades, crown) and frame (slate → bronze → silver → gold → gradient).
- **AI portraits** (`lib/portraits.ts`):
  - They're painted only when the saved key is an OpenAI key, called directly from the browser (OpenAI allows CORS).
  - It tries `gpt-image-1` at low quality first and falls back to `dall-e-3`, remembering whichever model worked.
  - Images are shrunk to 320px WebP on a canvas and stored in IndexedDB.
  - Changes to your look are debounced, a failing key stops after one attempt, and users can opt out in Settings.
  - The prompts (`lib/portrait-prompts.ts`) describe original characters in a general shōnen style and name no existing series or characters.

---

## Project structure

```
app/
  page.tsx                 Single-page shell: picks the screen, starts portrait sync
  globals.css              Theme, orb/waveform/sheet animations, reduced-motion rules
  api/
    sessions/route.ts      POST start a session · DELETE end it and score
    transcribe/route.ts    Audio → text (Whisper), format sniffing
    converse/route.ts      Transcript → streamed persona reply (SSE)
    tts/route.ts           ElevenLabs proxy (voice picked by labels)
    scenarios/route.ts     Persona and scenario catalogue
    scripts/route.ts       Parse uploaded PDF/.txt or pasted script
    alter-egos/route.ts    Build an Alter Ego from 4 answers
    keys/verify/route.ts   Check a key works (and has the models we need)
components/
  screens/                 Home, Session (+ results sheet), Debrief view, Progress, Settings, Script, Alter Ego
  ui/                      Orb, TalkControl, PersonaAvatar, UserAvatar, AvatarStudio, PageHeader
  charts/LineChart.tsx     Accessible SVG line chart (crosshair tooltip, table view)
hooks/
  useVoicePipeline.ts      Record → transcribe → converse → speak, with mic metering
lib/
  providers/               Groq · OpenAI · Anthropic adapters + factory
  scenarios.ts             Personas: accent, voice, brief, personality, opener
  prompt.ts                System prompt builder + filler detection
  scoring.ts               Trait scorers, stats, highlight/to-work-on moments, XP
  script.ts                Script parsing and line accuracy
  redis.ts                 Session storage helpers (2h TTL)
  voice.ts                 Gender-aware browser voice picker
  avatars.ts · portraits.ts · portrait-prompts.ts   Avatars and optional AI portraits
  audio.ts · haptics.ts · elevenlabs.ts · traits.ts · persona-style.ts · utils.ts
store/index.ts             Zustand store (persisted subset)
scripts/screenshots.mjs    Regenerates docs/screenshots (Playwright, mocked APIs)
.github/workflows/         CI: refresh screenshots when UI code changes
docs/screenshots/          Images used in this README (generated)
```

## API reference

All routes run on the Node runtime. Keys are sent per request in headers and never stored.

| Method | Route | Headers | Purpose |
|---|---|---|---|
| `GET` | `/api/scenarios` | none | List personas and scenarios |
| `POST` | `/api/sessions` | none | Start a session (`scenario_id`, `mode`, optional traits or script). Returns `session_id`, opener and cue |
| `DELETE` | `/api/sessions` | none | End a session: score it, return the results, delete the Redis keys |
| `POST` | `/api/transcribe` | `x-api-key` | `multipart/form-data` audio. Returns `{ text, duration_ms }` |
| `POST` | `/api/converse` | `x-api-key` | Transcript and metrics. Returns an SSE stream of tokens, then a final event (with script cue and accuracy in Script mode) |
| `POST` | `/api/tts` | `x-elevenlabs-key` | `{ text, gender, accent, persona }`. Returns `audio/mpeg` |
| `POST` | `/api/scripts` | none | PDF/.txt upload or `{ text }`. Returns the parsed script and characters |
| `POST` | `/api/alter-egos` | `x-api-key` | 4 answers. Returns an alter ego with 4 traits |
| `POST` | `/api/keys/verify` | `x-api-key` or `x-elevenlabs-key` | Checks the key works and has the required models |

---

## Getting started

**Requirements:** Node 20+, a free [Upstash Redis](https://upstash.com) database, and a free [Groq API key](https://console.groq.com/keys) to use the app.

```bash
git clone <your-fork-url> voiceup
cd voiceup
npm install
cp .env.example .env.local      # then fill in the Upstash values
npm run dev                     # http://localhost:3000
```

Open the app, go to **Settings**, paste your Groq key (it stays in your browser), then pick a persona and tap **Start talking**.

### Environment variables

| Variable | Required | Description |
|---|---|---|
| `UPSTASH_REDIS_REST_URL` | ✅ | Upstash REST URL |
| `UPSTASH_REDIS_REST_TOKEN` | ✅ | Upstash REST token |
| `GROQ_LLM_MODEL` | | Override the Groq chat model (default `openai/gpt-oss-120b`) |
| `ELEVENLABS_MODEL` | | Override the ElevenLabs model (default `eleven_flash_v2_5`) |

AI keys are **not** environment variables. Each user pastes their own key in Settings.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run type-check` | `tsc --noEmit` |
| `npm run screenshots` | Regenerate the README screenshots (see below) |

### Updating screenshots

The images in `docs/screenshots/` are generated, not hand-made, so they always match the current UI.

- **Locally:** run `npm run screenshots` (about 30 s). It builds a production copy in a temp folder (your `.next` and dev server aren't touched), loads demo data, drives every screen with Playwright and a fake microphone, and overwrites the PNGs. API calls are mocked in the browser, so **no keys or Redis are needed**. It uses your installed Chrome, or Playwright's Chromium (`npx playwright install chromium`).
- **Automatically:** `.github/workflows/screenshots.yml` runs the same script whenever UI code (`app/`, `components/`, `hooks/`, `lib/`, `store/`) changes on `main`/`master`, and commits any changed images. You can also run it by hand from the Actions tab.
- **Adding a screen:** add a step to `capture()` in `scripts/screenshots.mjs` and reference the new PNG here.

## Deployment (Netlify)

1. Push the repo to GitHub and import it in Netlify. `netlify.toml` sets the build command and Node 20; Netlify detects Next.js and adds its runtime automatically.
2. Add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` under **Site settings → Environment variables**.
3. Deploy. The security headers and CSP in `netlify.toml` allow:
   - the microphone, for this site only
   - calls to Upstash, Groq, OpenAI and Anthropic
   - `data:` and `blob:` images for avatars and portraits

## Privacy and security

- **Keys never leave your browser except in requests to the provider.** They're stored in `localStorage`, sent per request in a header, and forwarded by the server without being logged or saved.
- **Audio isn't stored.** Each recording is sent once to the speech-to-text provider and discarded.
- **Conversation memory expires.** Redis keeps it for 2 hours at most and deletes it when you end the session.
- **No accounts and no analytics.** Progress lives in your browser. "Reset progress" in Settings wipes it.
- **Security headers.** The CSP allows only the APIs listed above; framing is denied (`X-Frame-Options: DENY`) and the microphone is limited to the site itself.

## Browser support

- **Best:** Chrome or Edge on desktop and Android. Both have the widest choice of Web Speech voices.
- **Safari (macOS/iOS):** works, recording MP4/AAC, which the server detects automatically. iOS has no browser vibration API, so haptics are silently skipped there.
- **Voices:** the browser voices depend on the operating system. For example, installing *Isha* or *Veena* on macOS gives Sakura an Indian-English female voice. An ElevenLabs key gives consistent, natural voices everywhere.

## Credits

- Avatars: [DiceBear](https://www.dicebear.com) **Lorelei** by Lisa Wischofsky, CC0 1.0
- Icons: [Lucide](https://lucide.dev)
- Personas, names and personalities are original characters. AI portrait prompts describe a general anime art style and reference no existing series or characters.
