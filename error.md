# Errors log

Every error we hit while building: what happened, what caused it, how we fixed it. Newest last.

---

### E1. `ffmpeg` not found on the Windows dev machine
- **When:** 26 Dec, environment check before writing `engine.to_wav`.
- **Symptom:** `which ffmpeg` finds nothing. `engine.to_wav` would raise `FileNotFoundError` on the first upload.
- **Cause:** ffmpeg isn't installed system-wide on this laptop. The Docker image installs it, but local dev had none.
- **Fix:** `engine._find_ffmpeg()` uses the system `ffmpeg` if it's on PATH, else the binary bundled by the
  `imageio-ffmpeg` pip package (in `requirements-dev.txt` only). Production (Docker) still uses apt's ffmpeg.
- **Status:** fixed, verified (`engine.FFMPEG` resolves; `try_take.py` converts files).

### E2. `UnicodeEncodeError: 'charmap' codec can't encode characters` when printing Tamil
- **When:** 26 Dec, live Sarvam STT smoke test.
- **Symptom:** Tamil transcription succeeded, then the script crashed while printing the words.
- **Cause:** the Windows console uses cp1252 by default, which has no Tamil/Devanagari characters. Not an app bug.
- **Fix:** run scripts with `PYTHONIOENCODING=utf-8`; `scripts/try_take.py` calls `sys.stdout.reconfigure(encoding="utf-8")`.
  The server never prints transcripts (privacy rule), so it isn't affected.
- **Status:** fixed.

### E3. Sarvam 105B returns broken JSON: `JSONDecodeError` after ~4000 tokens of whitespace
- **When:** 26 Dec, live scene-generation test (2 of 8 calls).
- **Symptom:** `json.loads` fails with e.g. `Expecting value: line 1950 column 3`; `finish_reason="length"`,
  `completion_tokens=4000`, content is ~6 KB of which ~5.9 KB is spaces and newlines.
- **Cause:** a known failure of constrained (json_schema) decoding: the model degenerates into emitting whitespace
  between JSON tokens until it hits `max_tokens`. `strict: true` doesn't prevent it.
- **Fix:** (a) lowered scene `max_tokens` from 4000 (BUILD.md) to 1500 in `sarvam_api.ask`, since valid scenes use
  ≤550 tokens, so a runaway fails in ~2 s instead of ~6 s and costs fewer credits; (b) `rounds.make_scene` treats
  JSON errors like any invalid scene: retry once, then a bundled fallback scene.
- **Status:** mitigated (can't be prevented on our side). Deviation from BUILD.md §4, reported here.

### E4. Sarvam 105B ignores the language: Tamil requests come back in English
- **When:** 26 Dec, live scene-generation test (2 of 2 Tamil calls with the §6 prompt as written).
- **Symptom:** title, setup and dialogue all in English; one title was literally "Title".
- **Cause:** the only language instruction was one line in the system prompt ("Write everything the user sees in Tamil"),
  which the model didn't follow.
- **Fix:** the user message now repeats it: `Language: Tamil. Write title, setup, character, partner_line and dialogue
  only in Tamil, in Tamil script (தமிழ்). Do not write them in English.` Re-test: 2 of 2 Tamil scenes in proper Tamil.
  `check_scene(raw, language)` also rejects a ta-IN/hi-IN scene unless most of its letters are in the right script.
- **Status:** fixed for the tests run; keep an eye on it.

### E5. LLM scenes that break the rules (zero emotion weights, `pause_before_word: 0`, short dialogue, names like "S1")
- **When:** 26 Dec, live scene-generation test.
- **Symptom:** one style had all four emotion weights = 0; a quick test gave `pause_before_word: 0` (forbidden);
  dialogues of 8–11 words (rule says 12–30); style name "S1", title "ProudParent".
- **Cause:** the model doesn't reliably follow every rule in the prompt.
- **Fix:** `prompts.check_scene` (Pydantic) rejects them, so we retry once, then fall back. Dialogue hard floor is 6 words, not 12,
  so usable short scenes aren't thrown away.
- **Status:** handled by validation.

### E6. Only 3 of 9 live LLM scenes passed `check_scene`
- **When:** 27 Dec, live acceptance test with the real `prompts.py` (3 scenes × en/ta/hi).
- **Symptom:** rejections for `pause_before_word` 0 or past the end of the dialogue, a style with all-zero
  emotion weights, junk style names ("S1"), wrong script (×2). With one retry, ~44% of requests would have
  fallen back to the same 3 bundled scenes.
- **Cause:** the model makes small slips that don't change what the scene means; the check threw the whole scene away.
- **Fix:** `prompts.repair_scene(raw)` runs before `check_scene` (called from `rounds.make_scene`): bad pause index → -1,
  drop a zero-weight style while 2 remain, keep the first 3 styles, rename junk style names from their strongest emotion.
  `check_scene` stays strict. Re-test: **6 of 9** pass first time (≈89% with one retry). Remaining failures are real
  (runaway JSON, wrong script, a single style). Tests: `tests/test_repair.py`.
- **Status:** fixed.

### E7. LLM tips misread the facts: "Slow down on the word *with*", and Tamil tips containing "(pauses)"
- **When:** 27 Dec, first full HTTP round with the real key.
- **Symptom:** `missed_word: "with"` (should have paused **before** "with") became a tip about rushing; Tamil tips
  copied English bar names in brackets.
- **Cause:** the LLM got raw keys like `{"bar": "pauses", "side": "too_low"}` and `missed_word` with no explanation.
- **Fix:** `tips_messages` sends the same facts spelled out in plain words (`"biggest_misses": ["spoke too fast"]`,
  `"should_pause_just_before_word": "with"`), plus a note to write only in the language's script and not copy English labels.
  `tip_facts` keeps its keys, so `template_tips` is unchanged. Re-test: English tips correct; Tamil tips clean.
- **Status:** fixed. `test_prompts.py::test_tips_messages` updated (it pinned the old raw-JSON message).

### E8. Junk scene title "TCA-006" in a Tamil scene
- **When:** 27 Dec, live round.
- **Cause:** the script check looks at all the text together, so a short Latin code title still passes.
- **Fix:** `repair_scene` replaces a title with digits, under 3 letters, or literally "Title" with the `character` name.
- **Status:** fixed.

### E9. API tests returned 500 while `prompts.py` was being written in parallel (backend agent)
- **Symptom:** two webm/mp4 upload tests failed with 500 in one run; another run had `FileNotFoundError` for `fallback_scenes.json`.
- **Cause:** a race between agents. A temporary conftest helper picked which skeleton functions to stand in for by
  reading `prompts.py` from disk (`inspect.getsource`) while the content agent was rewriting it, so it saw the new
  file but the old skeleton was still imported. `fallback_scenes.json` simply didn't exist yet.
- **Fix:** removed the stand-ins once `prompts.py` was finished; tests always use the real prompts. Both passed once the files landed.
- **Note:** if `fallback_scenes.json` is ever missing **and** the LLM fails, `/api/scenes` returns 500 `SERVER_ERROR`.

### E10. Stopping the server left port 8000 in use (backend agent)
- **Cause:** on Windows, `.venv\Scripts\python.exe` is a launcher that starts a child python; killing the launcher's
  PID leaves the child listening.
- **Fix:** stop the process that owns the port (`Get-NetTCPConnection -LocalPort 8000 -State Listen` → `OwningProcess`).

### E11. Content agent's own checks (no product code affected)
- A verification script's regex paired one code block's closing fence with the next block's opening fence → fixed by
  scanning line by line. A test case for "6 words is allowed" reused `pause_before_word=11` and would have failed
  for the wrong reason → caught before running, set to 3.

### E12. ESLint `react-hooks/refs`: 6 errors in `app/page.tsx` and `components/MicCheck.tsx` (frontend agent)
- **Cause:** eslint-config-next 16 ships eslint-plugin-react-hooks 7.1.1 with React Compiler rules that ban reading
  `ref.current` during render, including inside callbacks built during render
  (`errorActions.push({onClick: () => requestScene(lastMoodRef.current)})`).
- **Fix:** decide "can this be retried?" when the error is caught and store it in state as `resendable`; `ErrorBanner`
  takes its buttons as JSX children instead of an `actions` array built during render. No lint rules disabled.

### E13. `.gitignore` from create-next-app ignored `.env.local.example` (frontend agent)
- **Cause:** the template ignores `.env*`.
- **Fix:** added `!.env.local.example` to `frontend/.gitignore`.

### E14. Layout bugs at 360 px width (frontend agent, found in a browser test)
- Header wrapped ("·" alone on a line) → `whitespace-nowrap` + compact language chip.
- Mic-check record button below the fold → shared sticky `ControlBar`.
- "Your line" hidden under the sticky bar while recording → `scrollIntoView({block:"nearest"})` + `scroll-mb-56`.
- Cue-failure message scrolled off-screen → recorder problems now shown inside the sticky bar.

### E15. "Skip cue" → "We couldn't start your microphone" after a dev hot reload (frontend agent)
- **Cause:** Fast Refresh re-ran effect cleanups, so `useRecorder` released the stream while the Recorder still sat
  in its `cue-failed` state; `record()` then had no stream.
- **Fix:** `hasMic()` in the hook; `startRecording` reopens the mic from the tap if the stream is gone. Also covers an unplugged mic.

### E16. npm `EBADENGINE` warnings (frontend agent)
- **Cause:** transitive packages (hookified, hashery) want Node ≥ 22.18; this machine has 22.14.
- **Fix:** none needed locally (warnings only, build passes). **Use Node ≥ 22.18 on Vercel/CI.**

### E17. Tips gave feeling advice in Delivery-score mode and mixed up facts (live browser round)
- **When:** 27 Dec, first browser round against the real backend.
- **Symptom:** "Commit to the feeling so the bitterness comes through" with no emotion model loaded (nothing measured
  it); `words_said_too_fast: ["but","would"]` became "watch your volume on but and would".
- **Cause:** the model improvises from the scene setup despite "Use only those facts".
- **Fix:** the tips note now says each tip must fix exactly one listed fact (and what the pause/fast-word facts mean),
  and, when no feeling was measured and the read isn't flat, "don't give feeling tips". Re-test (3 live calls):
  "Add a pause right before empire." / "Slow down on but and would." Tamil the same.
- **Status:** fixed.

### E17 (seen again). Feeling words still showed up in Delivery-mode tips
- **When:** 27 Dec, redesign walk-through, then measured live on the same facts.
- **Symptom:** "Add more pauses so the sadness isn't clear yet." / "Lower your pitch so the defeat comes through
  clearly." / "Commit fully to the feeling". The fact each tip fixed was right; the feeling was invented.
  English: **6 of 6** takes had one. Tamil and Hindi: 0 of 8.
- **Cause:** the setup and style name are full of feeling words ("You feel defeated and a little relieved",
  "Masquerade Regret"), and the model uses them to explain its tips. "Don't give feeling tips" didn't stop
  "…so the regret sounds grounded".
- **Fix:**
  1. Firmer note (`NO_FEELINGS_NOTE`): name no feeling, emotion or mood, and don't explain a tip with one.
     Alone this halved it: **4 of 8**.
  2. `prompts.feeling_words`: English, Tamil and Hindi word starts. Quoted words and the transcript words a tip is
     about (missed_word, rushed_words) are skipped. Checked by `check_tips(raw, facts)` only when no feeling was
     measured (`feelings_allowed`: a flat read, or the emotion bar is the best bar or a miss).
  3. `rounds._tips`: one retry told which words to drop, then `clean_tips` swaps any note that still names a
     feeling for template wording.
  Bug on the way: NFD normalising (to drop the Hindi nukta) split Tamil vowel signs, so "சோகம்" wasn't found; it
  now recomposes to NFC.
- **Re-test (live):** full pipeline, English **0 of 8**, Tamil 0 of 4, Hindi 0 of 4. Tips stay specific
  ("Pause just before final.", "Lower your pitch to stay grounded."), 0.2–0.7 s. Tests: **174 passed** (20 new;
  the API test's fake reply "Your anger came through clearly." became neutral, since the app now rejects it).
- **Status:** fixed.

### E18. Spotlight beam and haze invisible after the redesign
- **When:** 27 Dec, first look at the new design.
- **Symptom:** flat black page; none of the `.atmos` layers showed.
- **Cause:** the layers sit at `z-index: -1`, and `body` had a background colour, which paints over negative-z children
  of the root stacking context. The beam's conic gradient was also aimed up, off the screen.
- **Fix:** only `html` paints the background; the cone is centred on 180° (pointing down from the top edge).
- **Status:** fixed.

### E19. Desktop: the sticky score rail slid over the A/B players and the buttons
- **When:** 27 Dec, desktop results screen, scrolling down.
- **Cause:** a sticky element is limited by its parent; the rail's parent was the whole results grid, so it kept sticking
  past the two-column part into the full-width rows below it.
- **Fix:** the two columns get their own wrapper (`display: contents` on phones, grid on desktop), so the rail stops there.
- **Status:** fixed.

### E20. Desktop: the page jumped under the header when a take started
- **Cause:** the phone fix from E14 (scroll the active line into view above the sticky deck) also ran on desktop.
- **Fix:** it only runs below 1024 px; on desktop the whole scene is already beside the deck.
- **Status:** fixed.

### E21. Desktop: side columns sat a few pixels lower than the main column
- **Cause:** sticky `top` (112 px) was larger than where the columns naturally start (~105 px), so they were pushed down
  even at rest. Also: the header's fade had hard edges on wide screens because it was only as wide as the content column.
- **Fix:** sticky `top` is 96 px; the header is full width with its content on the column.
- **Status:** fixed.

### E22. `tsc` on a fresh checkout: "Cannot find name 'LayoutProps'"
- **When:** 27 Dec, reviewing PR #1's frontend in a new worktree.
- **Cause:** Next.js 16 declares `LayoutProps` / `PageProps` in generated files under `.next/types`; a fresh clone has
  none until `next dev` or `next build` has run once.
- **Fix:** run `next build` (or `next dev`) before `tsc --noEmit`, also in CI. Not a code bug.
- Also seen: pointing the worktree's `node_modules` at another folder (a junction) makes Turbopack fail with
  "Could not find the Next.js package": it won't resolve files outside the project root. `npm ci` in place fixed it.
- **Status:** known; nothing to change in the app.

### Not an error: "It looks like you switched microphones" during the automated browser test
- Our test replaced the mic with a WebAudio stream; Chrome gives every such stream a new `deviceId`
  (`WebAudio-<uuid>`), so the app correctly asked for a new mic check. Real mics keep a stable id per site.
  The test pinned a stable id and continued. Worth checking on real phones (Phase 4).
