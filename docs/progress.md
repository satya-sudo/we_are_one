# Development Log

## 2026-11-25

- Confirmed the product direction as a system media output that groups nearby phone speakers. Recorded original-app playback, all three streaming targets, and host speaker participation as product requirements.
- Built the browser prototype. The Mac publishes a shared schedule, and each phone estimates its clock offset and schedules 32 generated beats using Web Audio. A delay slider adjusts a device’s playback.
- Checked JavaScript syntax for both files. The environment blocked local HTTP verification. The first physical test remains open.
- Added the project report, roadmap, decisions, and test procedure. The next empirical step is the two-phone playback test. The iPhone output route can be investigated independently.

## 2026-11-26

- Added a two-minute drift check, browser audio-output timestamp compensation, and per-phone network and missed-beat diagnostics.
- Verified the local HTTP routes and simulated client timing, including two clocks, different speaker delays, concurrent starts, and a server restart.
- Updated the physical procedure to compare the start and finish of a two-minute run. Actual speaker timing and browser behavior remain pending.
- Identified the iOS 27 Media Device extension as a candidate system-output route. Documented its entitlement requirement, real-time audio path, and physical validation steps.
- Saved reproducible HTTP and simulated timing checks in the repository so future changes can run the same baseline before pushing. Both passed on the Mac.

## 2026-12-16

- Fixed the missed-beat count when the browser resumes polling after the session ends. A simulated interruption confirmed that remaining beats are counted once and that expired beats stay silent. Physical playback is still pending.

## 2026-12-17

- Kept the speaker resume prompt visible when an in-flight network check finishes after audio is suspended. Simulated successful and failed requests confirmed that scheduling waits until the speaker resumes.

## 2026-12-22

- Reset the browser clock samples after a failed poll so the first successful request can realign playback. Verified with a simulated clock offset change after a network failure.

## 2026-12-23

- Cleared clock samples when browser audio suspends and discarded network responses from before the suspension. Simulated successful and failed requests confirmed that the next beat after re-enabling the speaker uses a fresh clock sample.

## 2026-12-26

- Reproduced a queued click surviving a simulated speaker pause. The browser now cancels future clicks on suspension and checks their deadlines again on resume. Physical interruption recovery remains pending.

## 2026-12-27

- Added a stable summary for each phone after playback. Locked the delay during the run so later adjustments apply to the next test. Simulated checks verified the scheduled and skipped counts, result retention, and handling of a phone joining after the test ended. Speaker alignment still requires a listening test.

## 2026-12-31

- Added a Wi-Fi audio check that delivers 32 shared diagnostic noise pulses as mono 8 kHz PCM in half-second blocks. Phones request up to 1.5 seconds ahead and use the existing clock and delay controls. The local HTTP test compared both copies of every block. Simulated clients scheduled the same targets and recovered after a truncated block. Physical playback, live input and original-app routing remain pending.

## 2027-01-01

- Reproduced a Wi-Fi audio request timeout longer than the 1.5-second prefetch window. The browser now aborts the first download after 600 ms when at least 900 ms remain at request time. It retries a failed block once while its deadline is still ahead. The simulated stall recovered on time. Actual Wi-Fi latency and speaker alignment remain unmeasured.
