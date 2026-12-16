# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm start              # Dev server on http://localhost:3000
npm run build          # Production build
npm test               # Jest in watch mode (CRA)
npm test -- --watchAll=false MyComponent.test.tsx  # Run a single test file (non-interactive)
npm run lint           # ESLint --fix on src/
npm run lint:check     # ESLint without fixing
npm run type-check     # tsc --noEmit
npm run format         # Prettier write
npm run code-quality   # format + lint + type-check + dead-code
npm run dead-code      # ts-prune
npm run unused-deps    # depcheck
```

This is a Create React App project (react-scripts 5). There is no separate build step for TS — CRA handles transpilation. `npm run eject` is one-way; don't run it.

## Architecture

The app is a **multi-app jazz training suite** rendered behind a `Menu` landing page. `src/App.tsx` is a thin React Router shell — each route mounts one independent feature app:

| Route | Component | Purpose |
|---|---|---|
| `/` | `Menu` | Landing/navigation |
| `/ear-training` | `EarTrainingApp` | Identify a played note in key context |
| `/scale-practice` | `ScalePracticeApp` | Play scales across keys with patterns |
| `/chord-practice` | `ChordPracticeApp` | Practice chord voicings/qualities |
| `/groove-practice` | `GroovePracticeApp` | Rhythm/groove patterns |
| `/sight-reading` | `SightReadingApp` | Read notation on staff |
| `/tunes-library` | `TunesLibraryApp` | Jazz standards repertoire tracker |

Each feature app is **self-contained** (its own state, audio setup, panels, CSS). They share three things only: the `UserContext`/`useUserData` data layer, the musical data in `src/data/`, and the `Tone.js` Sampler pattern.

### Audio (Tone.js)

Every app that plays sound instantiates its own `Tone.Sampler` loaded from the Salamander piano samples on `tonejs.github.io`. Two invariants:

1. **`Tone.start()` must be called inside a user gesture handler** before any playback (mobile/Safari requirement). Apps wrap this in an `initializeAudio()` async helper called on first interaction.
2. **Dispose the sampler in the `useEffect` cleanup** — leaking samplers leaks audio context resources. Pattern: `useEffect(() => { const piano = new Tone.Sampler(...); setPiano(piano); return () => piano.dispose(); }, [])`.

Scheduled playback uses `Tone.now() + offset` for chord timing; chord notes get a tiny per-note offset (e.g. `noteIndex * 0.01`) to avoid voice-stealing.

### Data persistence (dual-mode)

The app works **logged-out (localStorage)** and **logged-in (Firestore)**. The pattern, repeated across feature apps:

- `UserContext` (`src/contexts/UserContext.tsx`) wraps Firebase Auth — exposes `user`, `signIn`, `signUp`, `logout`.
- `useUserData` (`src/hooks/useUserData.ts`) loads/saves the user's data document from Firestore. **On first login, it migrates any `local_*` localStorage keys into Firestore and then clears them.**
- `userDataService` (`src/services/userDataService.ts`) is the only place that touches Firestore directly. The `UserData` interface there is the canonical schema for all per-feature data (`tunesMetadata`, `scalePracticeSessions`, `chordPracticeSessions`, `sightReadingSessions`, `earTrainingStats`, `groovePracticeSessions`).
- Feature apps read/write via `useUserData().mergeUserData(...)` when `user` is truthy; otherwise they read/write `localStorage` under keys prefixed `local_`. The localStorage keys must match the `UserData` field names (minus the `local_` prefix) for the migration to work.

When adding a new feature that persists data: add a field to `UserData`, write to Firestore via `mergeUserData` when logged in, mirror to `localStorage` under `local_<fieldName>` when not, and add the key to the migration list in `useUserData.ts`.

### Firebase config

`src/config/firebase.ts` reads `REACT_APP_FIREBASE_*` env vars from `.env`. Falls back to placeholder strings if vars are missing — auth will fail at runtime, not build time. CRA inlines `REACT_APP_*` vars at build time, so changing `.env` requires restarting `npm start`.

### Musical data conventions

- **Notes**: scientific pitch notation (`C4`, `F#3`, `Bb5`). The codebase uses sharps internally (`C#`, `F#`) for note identity; display names may flatten depending on key (`getNoteDisplayName(note, key)` in `keyCenters.ts`).
- **Keys**: 12 major keys defined in `keyCenters.ts` with display name and tonic.
- **Chord progressions**: defined in Roman numerals in `chordProgressions.ts`; `transposeProgression(progressionKey, targetKey)` returns concrete notes for a key.
- Scale/chord/groove/tune catalogs live as flat exports in `src/data/{scales,chords,grooves,groovePatterns,tunes}.ts`.

### Hook decomposition pattern (scale/chord apps)

`ScalePracticeApp` and `ChordPracticeApp` were split (commit `5ed04bb`) into three hooks each: `use*Audio` (sampler + timeouts), `use*Selection` (which keys/scales are picked), `use*Randomization` (shuffle order). When extending these apps, keep the same separation rather than collapsing state back into the component.

## Code style

- ESLint extends `react-app` + `prettier`; **`simple-import-sort/imports` is enforced** — let the linter reorder imports rather than hand-sorting.
- Prettier: single quotes, semis, `arrowParens: avoid`, 80-col, trailing commas `es5`.
- TypeScript strict mode (CRA default tsconfig). Avoid `any`; types live in `src/types/index.ts` and feature-local files.
- Follow the existing component-per-app + Auth subfolder layout. Feature apps own their CSS file co-located with the `.tsx`.

## Reference docs in repo

`ARCHITECTURE.md`, `INVARIANTS.md`, `INTEGRATION.md`, and the per-folder `README.md` files describe the original ear-training-only architecture — they pre-date the multi-app split, so treat them as background rather than current truth where they conflict with the route table above. The Firebase/data integration docs (`USER_DATA_GUIDE.md`, `DATA_STORAGE_GUIDE.md`, `FIREBASE_SETUP_GUIDE.md`, `COMPLETE_DATA_INTEGRATION.md`) document the dual-mode persistence flow in more detail.
