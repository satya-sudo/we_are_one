# Test Plan and Results

## Two-phone playback

1. Place the iPhone and Android side by side. Connect both phones and the Mac to the same Wi-Fi.
2. In the prototype folder, run `node server.mjs`. Open the printed Wi-Fi address in iPhone Safari and Android Chrome.
3. Raise media volume, tap **Enable speaker** on both phones, and keep both screens open. Confirm that each plays a short click when enabled.
4. Select **16-second check** on the phone that starts the session. Leave both playback delays at 0 ms. Tap **Start sync test** on either phone. Listen for a single click or a double click at the start and end.
5. If you can identify the earlier phone, increase its **Playback delay** in small steps. Restart the test and repeat at the same setting. Record both delays and whether the clicks stay together.

After the short check passes, run **2-minute drift check** with the same delays. Compare the clicks in the first and last ten seconds. When **Test complete** appears, take a screenshot on each phone. The summary holds the delay used, beats scheduled, late beats skipped and best recent Wi-Fi round trip until the next run or server restart. A full run has 32 beats for the short check or 240 for the drift check. Scheduled beats count browser scheduling decisions. Confirm audible playback by listening. A growing separation is evidence of a timing problem. A non-zero skipped count indicates a device missed one or more scheduling deadlines. The round-trip figure measures the fastest recent exchange with the Mac, independent of speaker delay.

A pass requires both audible speakers and one perceived click on two consecutive runs at the recorded settings. This is a listening test. A microphone recording and waveform measurement can quantify timing later.

## Wi-Fi audio delivery

Enable both speakers and start **16-second Wi-Fi audio check** from one phone. Keep both pages open. Listen for single clicks at the beginning and end. Record each screen’s scheduled count, skipped count and **Missing audio at deadline**. The last figure counts skipped beats whose audio was unavailable at scheduling time. A complete run schedules 32 of 32 with zero missing blocks. Listening is still required to judge alignment.

## Automated checks

Run `node --test tests/*.test.mjs` from the project directory with Node.js 22 or later. The timing check simulates Web Audio clocks without speakers. The HTTP check starts a temporary server on an available port and requires local socket access.

## Results

| Date | Check | Result |
| --- | --- | --- |
| 2026-11-25 | Node syntax checks for server and browser script | Passed |
| 2026-11-25 | Local HTTP endpoint verification | Blocked by the execution environment’s socket permissions |
| 2026-11-26 | HTTP smoke test for both modes, concurrent starts, clock identity and unknown routes | Passed on the Mac |
| 2026-11-26 | Simulated phone timing with different clocks and output delays | Passed, including fallback timing, duplicate prevention, missed deadlines and a server restart |
| 2026-12-16 | Simulated polling interruption spanning session end | Passed. Expired beats stay silent and are counted once. |
| 2026-12-17 | Simulated audio suspension during a network check | Passed for successful and failed requests. Future beats resume after re-enabling the speaker. |
| 2026-12-22 | Simulated network failure followed by a changed clock offset | Passed. The next beat uses the fresh timing sample. |
| 2026-12-23 | Simulated audio suspension followed by a clock offset change | Passed. The first beat after re-enabling uses the new offset. |
| 2026-12-26 | Simulated pause with a click already queued | Passed. An early return rescheduled the click. A later return skipped it once and scheduled the next beat. |
| 2026-12-27 | Simulated end-of-run summary | Passed. Results retained the original delay, reset on a new session and excluded a session already over on arrival. |
| 2026-12-31 | Local HTTP packet delivery and two simulated clients | Both requests for each of 32 blocks returned identical bytes. Both simulated schedules aligned. One deliberately truncated block was skipped and playback recovered on the next beat. |
| 2027-01-01 | Simulated stalled and truncated audio downloads | A retry scheduled the first beat at its original target. Two truncated responses caused one skip, then the next beat stayed on schedule. |
| Pending | iPhone Safari and Android Chrome playback | Requires physical devices |

For the physical test, record phone models, OS versions, the delay on each phone, whether each speaker made the enable click, and whether the shared beat sounded single or doubled at the start and end.
