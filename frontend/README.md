<p align="center">
  <img src="../docs/banner.png" alt="ActCoach — Voice Acting Coach" width="100%" />
</p>

# ActCoach — Frontend

Next.js (App Router) + TypeScript + Tailwind CSS v4 frontend using CSS Modules and feature-folder colocation.

## Screens

| Home | Mic Check |
|---|---|
| ![Home screen](../docs/screenshots/home.png) | ![Mic Check screen](../docs/screenshots/mic-check.png) |

| Practice | Scoring |
|---|---|
| ![Practice screen](../docs/screenshots/practice.png) | ![Scoring screen](../docs/screenshots/loading.png) |

### Results
![Results screen](../docs/screenshots/results.png)

## Run

```bash
cp .env.local.example .env.local
npm install
npm run dev
```

Default URLs:
- Frontend: `http://localhost:3000`
- Backend: `http://localhost:8000` (`NEXT_PUBLIC_API_URL`)

The backend must allow `ALLOWED_ORIGIN=http://localhost:3000`.

### Testing on a phone

Microphone access requires `https://` or `localhost`. For LAN testing, run `npx next dev --experimental-https` and serve the backend over HTTPS as well.

## Structure

```text
frontend/
├── app/
│   ├── globals.css
│   ├── icon.svg
│   ├── layout.tsx
│   ├── page.module.css
│   └── page.tsx
├── components/
│   ├── layout/          # BackgroundWash, Header, PageContainer
│   └── ui/              # Alert, AudioWave, Button, Heading, Icons, Spinner, Text
├── features/
│   ├── home/            # HomeScreen, ScenePromptBar, MoodQuickCards, LanguageDropdown
│   ├── mic-check/       # MicCheckScreen, MicButton, useMicCheck
│   ├── practice/        # PracticeScreen, ScriptCard, RecordDock, usePractice
│   └── results/         # ResultsScreen, ScoreHero, FeedbackCard, ScoreBreakdown, WaveformPlayer
├── hooks/               # useAudioRecorder, useSessionFlow
├── services/            # api, storage
├── types/               # api, language, mic, scene, score
├── constants/           # languages, messages, moods
└── utils/               # audio, format
```

## Notes

- Recording starts only after the cue `ended` event so partner audio never leaks into the take.
- Upload filenames are `take.webm` or `take.m4a` to match the recorded MIME type.
- Mic-check sentences in `constants/languages.ts` must stay identical to the backend.
- Baselines are stored per language alongside the microphone `deviceId` in `localStorage`.
- Styles live in colocated `*.module.css` files using shared tokens from `app/globals.css`.
