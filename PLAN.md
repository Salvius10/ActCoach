# Voice Acting Coach: project plan

Working title. Read this first, then `BUILD.md` for the technical details.

## What we are building

A web app that gives you a short scene, plays the other character, records you acting your line, and tells you how well your voice carried it and what to change.

- **Event:** Sarvam Year-End Hackathon
- **Hard deadline:** 12 AM IST, 30 December 2026. 29 December is the last full day.
- **Likely track:** the "learn a new skill" resolution track. Confirm the exact name on the hackathon site.
- **Languages:** Tamil and English first, then Hindi. All three use the same code.

## The idea that makes it work

There is no single correct way to say a line, so we never ask an LLM "is this right?" or "score this out of 10".

1. The LLM writes the scene **and** 2-3 different valid ways to act it (for example "whispered grief" and "bitter rage"), using fixed labels such as `pace: slower`.
2. Plain code measures the voice and compares it with every valid way. The best match becomes the score.
3. The LLM only turns the measured misses into friendly tips.

## User flow

1. **Mic check** (first visit): read one normal line. This becomes the personal baseline.
2. **Scene:** see the setup ("You're a sad villain about to die") and the dialogue.
3. **Cue:** hear the other character's line.
4. **Record:** one take, 25 seconds at most.
5. **Results:** a score out of 100, six bars, one thing done well and up to two tips.
6. **Better take:** hear your own recording with pitch, pace, pauses and volume corrected.
7. **Retry:** same scene, showing what changed since the last take.

## Scoring

| Bar | Points | Source |
|---|---|---|
| Emotion | 50 | our small model, compared with the scene's target mix |
| Pitch, pace, pauses, loudness, strength | 10 each | formulas, compared with the user's mic check |

A flat, no-acting read then loses marks on the total.

**Why emotion is half:** the first design gave five equal bars. Tested on 831 acted English takes, a flat read averaged 52 and the wrong emotion 59, too close to the right emotion at 76. With this formula the averages are 72 for the right emotion, 44 for the wrong one and 30 for a flat read.

## Scope

**Must have:** the seven steps above, in Tamil and English, on a public link that works on a phone.

**If time allows:** Hindi, a shareable score card, take history on the device.

**Not building:** face tracking, voice cloning, logins, a database, LangChain or LangGraph, payments, LLM-generated scores.

## Build phases

Do them in order. Don't start a phase until the one before it passes its check.

### Phase 1: prove the measurements (first, before any UI)

- [ ] Set up the repo, `.env`, and the engine code from `BUILD.md`
- [ ] Command-line script: mic-check file + take file in, dials and score out
- [ ] Record the same line flat, sad, angry, happy and afraid on a real phone

**Check:** angry has clearly higher strength than sad, and both differ from flat. If they don't, stop and fix this before building anything else.

### Phase 2: collect voices and train the emotion model (27 Dec)

This needs other people, so ask them early.

- [ ] Get 5 or more friends to record. Each says 4 lines in each of 5 emotions (angry, happy, sad, afraid, normal), which is 20 clips
- [ ] Include every language the app supports
- [ ] Get a clear yes from each person to use their voice for training
- [ ] Run the training script and read its accuracy on unseen speakers

**Check:** at least 45% on unseen speakers across the five emotions, where guessing gets 20%. The 45% is a starting target, not a proven line. If it's lower, record more people rather than tuning the model.

### Phase 3: backend (27-28 Dec)

- [ ] Sarvam client: scene, transcription, speech
- [ ] The four endpoints in `BUILD.md`
- [ ] Better take
- [ ] Fallback scenes and tips, usage caps, tests

**Check:** a full round works from the command line with a real Sarvam key.

### Phase 4: frontend (28 Dec)

- [ ] Mic check, scene, recorder, results, retry
- [ ] Tested on one Android phone, one iPhone and a laptop

**Check:** someone who has never seen the app finishes a round without help.

### Phase 5: deploy, tune, submit (29 Dec)

- [ ] Public link live by midday
- [ ] Tune the ranges using at least 10 real takes
- [ ] README, demo video, public repo
- [ ] Freeze the code at 6 PM, then fix breaking bugs only
- [ ] Submit well before midnight

Commit every day, because daily commits earn leaderboard points.

## Risks

| Risk | What we do |
|---|---|
| Emotion model is weak on Indian voices | Train on our own recordings, not foreign datasets. A model trained on one language scored only 33-47% on another |
| No model at all | The app still runs, but shows "Delivery score" and no emotion bar. This mode is weak: it barely separates the right emotion from the wrong one |
| Phone browser changes the volume | Turn off auto gain and warn the user if the browser ignores it |
| Sarvam is slow or fails | Bundled fallback scenes, template tips, clear retry message |
| Public link burns the 1,000 credits | Per-visitor and daily caps |
| Better take sounds robotic | Keep edits small (limits are in `BUILD.md`) and hide it if it fails |

## Demo script (90 seconds)

1. Read the villain's line flat. The score is low.
2. Read one tip aloud.
3. Act it properly. The score jumps.
4. Act the **same line** in the other valid style. It also scores well, which shows there's more than one right answer.
5. Play your own voice corrected.
6. Say what's Sarvam (scene, tips, word timing, partner voice) and what you engineered yourself (measuring, emotion model, scoring, corrected take).

Practise with real takes. Never fake a score in the video.

## Submission checklist

- [ ] Public GitHub repo, with no API key and no voice recordings in it
- [ ] README with what it does, how it works, a screenshot, and setup steps
- [ ] Live link
- [ ] Demo video
- [ ] All three Sarvam products used in the code: Sarvam 105B, Saaras v4, Bulbul v4 Flash
- [ ] Problem statement, chosen track and teammates
- [ ] Discord checked for the final submission form and the rules on outside libraries

## Decide before you start

1. Final product name
2. Solo or team (4 people at most)
3. Whether Hindi is in the first version
