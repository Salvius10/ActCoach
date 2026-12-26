# Voice Acting Coach: frontend

Next.js (App Router) + TypeScript + Tailwind. One page that runs a small state machine:

```
language -> mic check -> scene (mood -> cue -> recording) -> analysing -> results -> try again / new scene
```

## Run

```bash
cp .env.local.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:8000
npm install
npm run dev                         # http://localhost:3000
```

The backend must allow this origin (`ALLOWED_ORIGIN=http://localhost:3000`).

`NEXT_PUBLIC_API_URL` is baked in at build time, so set it before `npm run build` (and in Vercel's project settings).

### Testing on a phone

The microphone only works on `https://` or `localhost`. On a phone over the LAN, use
`npx next dev --experimental-https` (accept the self-signed certificate), and serve the backend over
https too, or the browser blocks the API calls as mixed content. Easiest is to deploy both.

## Layout

| Path | What it does |
|---|---|
| `app/page.tsx` | The state machine: which screen shows, error handling per API code, retry/new scene |
| `app/layout.tsx` | Fonts (Noto Sans, Noto Sans Tamil, Noto Sans Devanagari, Fraunces), metadata, viewport |
| `app/globals.css` | Stage theme tokens, spotlight background, focus ring, reduced motion |
| `components/LanguagePicker.tsx` | English, தமிழ், हिन्दी |
| `components/MicCheck.tsx` | Fixed line per language, privacy note, records and saves the baseline |
| `components/MoodPicker.tsx` | Mood chips, "Surprise me", free text |
| `components/Recorder.tsx` | One take: mic -> partner cue -> "Your line!" -> stop / 25 s auto-stop; "Skip cue" |
| `components/SceneCard.tsx` | Setup, character, partner line, your line (highlights the active one) |
| `components/Results.tsx` | Score, style, praise and tips, bars, "Your take" / "Better take", buttons |
| `components/ScoreBars.tsx` | Bars labelled in words and colour, change since the last take |
| `components/ErrorBanner.tsx` | Error banner with actions, and the small warnings banner |
| `components/ControlBar.tsx` | Sticky bottom bar holding the big record button |
| `components/RecordButton.tsx` | The big round button with countdown ring |
| `lib/api.ts` | Typed client for the API contract (BUILD.md §5), error mapping, cue cache |
| `lib/recorder.ts` | `useRecorder`: the one mic module for mic check and takes (BUILD.md §9 settings) |
| `lib/storage.ts` | Baseline per language + mic deviceId in localStorage, all calls in try/catch |
| `lib/lines.ts` | Languages, mic-check lines (must match the backend), privacy note, moods |

## Notes

- Recording starts only after the cue's `ended` event, so the partner line never leaks into the take.
- Upload names are `take.webm` or `take.m4a` to match the recorder's MIME type.
- The baseline is opaque: it is stored and sent back exactly as the server returned it.
- A new mic check is asked for when the language changes, when the mic's `deviceId` differs from the
  one used for the mic check, or when the server answers `NEW_MIC_CHECK`.
