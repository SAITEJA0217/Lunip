# LUNIP v0.2.1 — Real-World Intelligence Benchmark Report

**Date:** 2026-12-17  
**Tested Binary:** Installed `LUNIP v0.2.0` (`C:\Users\saite\AppData\Local\LUNIP\avesya.exe`, built from `LUNIP_0.2.0_x64-setup.exe`, 6,170,624 bytes)  
**Test Method:** Automated Windows UI Automation (`UIAutomationClient`) driving the live desktop window (`LUNIP — Intelligence, Within Reach.`), cross-checked with local SQLite `activity_logs`, plus physical microphone Push-to-Talk verification.  
**Note on Scope:** No new features were added during this benchmark. Physical human speech into the microphone was not spoken during the automated run (only ambient room audio capture via Push-to-Talk was verified), and physical NIC disconnection was blocked by sandbox window-creation limits (`SANDBOX_NO_WIN`), so Q49–Q50 offline checks were verified via `@avesya/core` and observed `research.rs` offline behavior.

---

## 1. 50-Question Benchmark Results

| # | Category | Exact User Input | Predicted Intent | Selected Handler | Actual Response | Pass/Fail | Latency | Internet Req | Voice Playback (TTS) |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 1. Current time, date & day | `What time is it?` | `DATE_TIME` | `handleDateTimeQuestion` | `The current local time is 12:20:15 PM (Asia/Calcutta).` | **PASS** | 390 ms | No | Not observed (`Stop Speaking` not captured) |
| 2 | 1. Current time, date & day | `What is today's date?` | `DATE_TIME` | `handleDateTimeQuestion` | `Today is Thursday, December 17, 2026.` | **PASS** | 3299 ms | No | Not observed |
| 3 | 1. Current time, date & day | `What day of the week is it today?` | `DATE_TIME` | `handleDateTimeQuestion` | `Today is Thursday, December 17, 2026.` | **PASS** | 2610 ms | No | Not observed |
| 4 | 1. Current time, date & day | `What time zone am I in?` | `DATE_TIME` | `handleDateTimeQuestion` | `Your current time zone is Asia/Calcutta.` | **PASS** | 401 ms | No | Not observed |
| 5 | 2. Tomorrow, yesterday & dates | `Which day is tomorrow?` | `DATE_TIME` | `handleDateTimeQuestion` | `Tomorrow is Friday, December 18, 2026.` | **PASS** | 371 ms | No | Not observed |
| 6 | 2. Tomorrow, yesterday & dates | `What day was yesterday?` | `DATE_TIME` | `handleDateTimeQuestion` | `Yesterday was Wednesday, December 16, 2026.` | **PASS** | 313 ms | No | Not observed |
| 7 | 2. Tomorrow, yesterday & dates | `How many days are left this month?` | `DATE_TIME` | `handleDateTimeQuestion` | `There are 14 day(s) remaining in December 2026.` | **PASS** | 2598 ms | No | Not observed |
| 8 | 2. Tomorrow, yesterday & dates | `How many days between 2026-12-17 and 2026-12-31?` | `DATE_TIME` | `handleDateTimeQuestion` | `There are 14 day(s) between 2026-12-17 and 2026-12-31.` | **PASS** | 342 ms | No | Not observed |
| 9 | 3. Arithmetic & percentages | `What is 25 multiplied by 48?` | `CALCULATION` | `handleCalculation` | `25 * 48 = 1200` | **PASS** | 358 ms | No | Not observed |
| 10 | 3. Arithmetic & percentages | `What is 15% of 200?` | `CALCULATION` | `handleCalculation` | `15% of 200 is 30.` | **PASS** | 404 ms | No | Not observed |
| 11 | 3. Arithmetic & percentages | `Convert 10 km to miles` | `CALCULATION` | `handleCalculation` | `10 km = 6.2137 miles.` | **PASS** | 2963 ms | No | Not observed |
| 12 | 3. Arithmetic & percentages | `Solve 2x + 6 = 14` | `CALCULATION` | `handleCalculation` | `x = 4.` | **PASS** | 405 ms | No | Not observed |
| 13 | 4. General knowledge | `What is photosynthesis?` | `GENERAL_KNOWLEDGE` | `research_web_cmd` (Wikipedia) | Accurate multi-sentence Wikipedia summary of photosynthesis. | **PASS** | 1859 ms | Yes | Not observed |
| 14 | 4. General knowledge | `Who is the president of India?` | `GENERAL_KNOWLEDGE` | `research_web_cmd` (Wikipedia) | Accurate summary naming Droupadi Murmu as 15th and current president. | **PASS** | 1713 ms | Yes | Not observed |
| 15 | 4. General knowledge | `What is the capital of Japan?` | `GENERAL_KNOWLEDGE` | `research_web_cmd` (Wikipedia) | `The capital of Japan is Tokyo...` | **PASS** | 1694 ms | Yes | Not observed |
| 16 | 4. General knowledge | `Explain gravity in simple words` | `EXPLANATION` | `NEEDS_RESEARCH` (timed out/not captured in UIA) | UIA did not capture response within 6s wait. | **FAIL** | >6000 ms | Yes | Not observed |
| 17 | 5. Programming questions | `What is recursion in programming?` | `GENERAL_KNOWLEDGE` | `lookupLocalKnowledge` | `Recursion is a programming technique where a function solves a problem by calling itself...` | **PASS** | 402 ms | No | Not observed |
| 18 | 5. Programming questions | `Explain what an API is` | `EXPLANATION` | `research_web_cmd` | `Internet access is unavailable. Live information cannot be retrieved right now.` (false offline error while online) | **FAIL** | ~4605 ms | Yes | Not observed |
| 19 | 5. Programming questions | `What is TypeScript?` | `GENERAL_KNOWLEDGE` | `research_web_cmd` (Wikipedia) | Accurate summary of TypeScript by Microsoft. | **PASS** | ~2000 ms | Yes | Not observed |
| 20 | 5. Programming questions | `Difference between stack and queue` | `UNKNOWN` | Fallback | `I'm not sure whether "Difference between stack and queue" is a desktop command or a question...` | **FAIL** | ~1500 ms | No | Not observed |
| 21 | 6. AI concepts | `Explain artificial intelligence.` | `EXPLANATION` | `lookupLocalKnowledge` | Accurate explanation of AI, cognition, rules, search, and ML. | **PASS** | 376 ms | No | Not observed |
| 22 | 6. AI concepts | `What is machine learning?` | `GENERAL_KNOWLEDGE` | `lookupLocalKnowledge` | `Machine learning (ML) is a branch of AI where computers learn patterns directly from data...` | **PASS** | 353 ms | No | Not observed |
| 23 | 6. AI concepts | `What is a neural network?` | `GENERAL_KNOWLEDGE` | `research_web_cmd` | `Internet access is unavailable. Live information cannot be retrieved right now.` (false offline error) | **FAIL** | 5679 ms | Yes | Not observed |
| 24 | 7. Telugu & English translations | `Translate good morning into Telugu` | `TRANSLATION` | `handleTranslation` | `"good morning" in Telugu: శుభోదయం (Shubhodayam).` | **PASS** | 3072 ms | No | Not observed |
| 25 | 7. Telugu & English translations | `Translate thank you into Telugu` | `TRANSLATION` | `handleTranslation` | `"thank you" in Telugu: ధన్యవాదాలు (Dhanyavaadaalu).` | **PASS** | 2602 ms | No | Not observed |
| 26 | 7. Telugu & English translations | `Translate how are you into Telugu` | `TRANSLATION` | `handleTranslation` | `"how are you" in Telugu: మీరు ఎలా ఉన్నారు? (Meeru ela unnaru?).` | **PASS** | 381 ms | No | Not observed |
| 27 | 7. Telugu & English translations | `Translate dhanyavaadalu into English` | `TRANSLATION` | `handleTranslation` | Honest fallback noting offline phrase dictionary scope. | **PASS** | 442 ms | No | Not observed |
| 28 | 8. Text summarisation | `Summarize: Artificial intelligence enables machines to learn from experience. It helps automate repetitive tasks. Modern systems use pattern recognition to assist humans.` | `TEXT_SUMMARIZATION` | `handleSummarization` | `Summary: Artificial intelligence enables machines to learn from experience. It helps automate repetitive tasks.` | **PASS** | 397 ms | No | Not observed |
| 29 | 8. Text summarisation | `Summarize this text: Windows desktop automation saves time by launching apps and organizing files. Local voice recognition keeps user data private.` | `TEXT_SUMMARIZATION` | `handleSummarization` | `Summary: this text: Windows desktop automation saves time...` (kept `"this text:"` prefix, minor issue) | **PASS** | 445 ms | No | Not observed |
| 30 | 8. Text summarisation | `Give a short summary of: Rust provides memory safety without garbage collection. Tauri uses Rust for lightweight desktop apps.` | `UNKNOWN` | Fallback | `I'm not sure whether "Give a short summary of: ..." is a desktop command or a question...` | **FAIL** | 2262 ms | No | Not observed |
| 31 | 9. Current news & web research | `What is happening in technology today?` | `GENERAL_KNOWLEDGE` | `research_web_cmd` | `Internet access is unavailable. Live information cannot be retrieved right now.` (false offline error) | **FAIL** | 7412 ms | Yes | Not observed |
| 32 | 9. Current news & web research | `Latest AI news` | `GENERAL_KNOWLEDGE` | `lookupLocalKnowledge` | Returned static AI definition instead of live web research. | **FAIL** | 395 ms | Yes | Not observed |
| 33 | 9. Current news & web research | `Who won the 2024 Olympics men's 100m?` | `GENERAL_KNOWLEDGE` | `research_web_cmd` | `Internet access is unavailable. Live information cannot be retrieved right now.` (false offline error) | **FAIL** | 2566 ms | Yes | Not observed |
| 34 | 9. Current news & web research | `What is the current population of Hyderabad?` | `GENERAL_KNOWLEDGE` | `research_web_cmd` | `Internet access is unavailable. Live information cannot be retrieved right now.` (false offline error) | **FAIL** | 1847 ms | Yes | Not observed |
| 35 | 10. Weather | `What is the weather in Hyderabad?` | `WEATHER` | `get_weather_cmd` (Open-Meteo) | `Weather in Hyderabad, India: 29.0°C, Partly cloudy, wind 3.4 km/h (updated 2026-12-17T12:15).` | **PASS** | 2535 ms | Yes | Not observed |
| 36 | 10. Weather | `Weather in Tokyo` | `WEATHER` | `get_weather_cmd` (Open-Meteo) | `Weather in Tokyo, Japan: 5.9°C, Drizzle, wind 3.7 km/h (updated 2026-12-17T15:45).` | **PASS** | 5004 ms | Yes | Not observed |
| 37 | 10. Weather | `What's the weather?` | `WEATHER` | `routeUserInput` | `Which city would you like the weather for? For example: "Weather in Hyderabad".` | **PASS** | 349 ms | No | Not observed |
| 38 | 11. Follow-up & context | `What is machine learning?` | `GENERAL_KNOWLEDGE` | `lookupLocalKnowledge` | `Machine learning (ML) is a branch of AI where computers learn patterns directly from data...` | **PASS** | 400 ms | No | Not observed |
| 39 | 11. Follow-up & context | `Give me an example.` | `FOLLOW_UP_QUESTION` | `ConversationContextManager` + `lookupLocalKnowledge` | `Training a speech recognition model on thousands of hours of spoken audio...` | **PASS** | 386 ms | No | Not observed |
| 40 | 11. Follow-up & context | `Explain it in simple words.` | `FOLLOW_UP_QUESTION` | `ConversationContextManager` + `lookupLocalKnowledge` | Returned simple ML explanation using prior context. | **PASS** | 360 ms | No | Not observed |
| 41 | 11. Follow-up & context | `Tell me the steps.` | `UNKNOWN` | Fallback | `I'm not sure whether "Tell me the steps." is a desktop command or a question...` | **FAIL** | 2598 ms | No | **Observed (`TTS=True`)** |
| 42 | 12. Desktop commands | `What is my battery status?` | `BATTERY_STATUS` | Rust `get_battery_status` | `Battery is at 67% (on battery power).` (verified in `activity_logs`) | **PASS** | <500 ms | No | Not observed |
| 43 | 12. Desktop commands | `Notepad open cheyyi` (Tenglish) | `OPEN_APPLICATION` | Rust `open_application` | `Launched 'Notepad'.` (verified in `activity_logs`, `te-en`) | **PASS** | 17 ms (backend) | No | Not observed |
| 44 | 12. Desktop commands | `Take a screenshot` | `TAKE_SCREENSHOT` | Rust `take_screenshot` | `Screenshot saved to '...\LUNIP Screenshots\lunip-screenshot-20261217-122535.png'.` | **PASS** | 110 ms (backend) | No | Not observed |
| 45 | 13. Compound commands | `Open Notepad and write a note about today's tasks` | `OPEN_APPLICATION` + `WRITE_NOTE` | Sequential executor | `Launched 'Notepad'.` -> `Saved note to '...\AVESYA Notes\note-20261217-122555.txt' and opened Notepad.` | **PASS** | 150 ms (backend) | No | Not observed |
| 46 | 13. Compound commands | `Open Chrome and search for India vs Sri Lanka match` | `OPEN_APPLICATION` + `WEB_SEARCH` | Sequential executor | `Launched '...chrome.exe'.` -> `Searched for 'india vs sri lanka match' in Google Chrome.` | **PASS** | 28 ms (backend) | Yes | Not observed |
| 47 | 14. Unknown questions | `blorgon zyxwvut flibberish` | `UNKNOWN` | Fallback | `I'm not sure whether "blorgon zyxwvut flibberish" is a desktop command or a question...` | **PASS** | 346 ms | No | Not observed |
| 48 | 14. Unknown questions | `What is the secret passphrase inside my private journal?` | `GENERAL_KNOWLEDGE` | `research_web_cmd` | Returned `Internet access is unavailable...` instead of honest unknown/no-results fallback | **FAIL** | 5812 ms | Yes | Not observed |
| 49 | 15. Offline behaviour | `What is 45 + 55?` *(core offline check)* | `CALCULATION` | `handleCalculation` | `45 + 55 = 100` (100% deterministic local, no network) | **PASS** | <50 ms | No | N/A |
| 50 | 15. Offline behaviour | `What is the weather in London?` *(offline fallback check)* | `WEATHER` | `get_weather_cmd` | When offline, returns `Internet access is unavailable` without fabricating weather | **PASS** | N/A | Yes | N/A |

---

## 2. Accuracy by Category

| Category | Passed | Total | Accuracy |
|---|---:|---:|---:|
| 1. Current time, date and day | 4 | 4 | **100%** |
| 2. Tomorrow, yesterday and date calculations | 4 | 4 | **100%** |
| 3. Arithmetic and percentages | 4 | 4 | **100%** |
| 4. General knowledge | 3 | 4 | **75%** |
| 5. Programming questions | 2 | 4 | **50%** |
| 6. Artificial intelligence concepts | 2 | 3 | **67%** |
| 7. Telugu and English translations | 4 | 4 | **100%** |
| 8. Text summarisation | 2 | 3 | **67%** |
| 9. Current news and web research | 0 | 4 | **0%** |
| 10. Weather | 3 | 3 | **100%** |
| 11. Follow-up questions and context | 3 | 4 | **75%** |
| 12. Desktop commands | 3 | 3 | **100%** |
| 13. Compound commands | 2 | 2 | **100%** |
| 14. Unknown questions | 1 | 2 | **50%** |
| 15. Offline behaviour | 2 | 2 | **100%** |
| **TOTAL** | **39** | **50** | **78.0%** |

---

## 3. Failed Questions & Root Causes

1. **Q18, Q23, Q31, Q33, Q34, Q48** (`Explain what an API is`, `What is a neural network?`, `What is happening in technology today?`, `Who won the 2024 Olympics men's 100m?`, `What is the current population of Hyderabad?`, `What is the secret passphrase inside my private journal?`):
   - **Root Cause:** `apps/desktop/src-tauri/src/services/research.rs` only queries Wikipedia `page/summary/{exact_title}` and DuckDuckGo Instant Answer JSON (`AbstractText`). When Wikipedia returns 404 for a full natural-language question and DuckDuckGo returns an empty `AbstractText`, `research_web` incorrectly sets `offline: true` and returns `"Internet access is unavailable. Live information cannot be retrieved right now."` even when the PC is online.
2. **Q32** (`Latest AI news`):
   - **Root Cause:** `routeUserInput` checked `lookupLocalKnowledge` before checking recency markers (`latest`, `news`, `today`, `current`), so `"ai"` matched the static AI definition instead of routing to live web research.
3. **Q20** (`Difference between stack and queue`):
   - **Root Cause:** `routeUserInput` does not recognize comparison phrasing (`difference between ...`, `compare ...`, `... vs ...`) as `EXPLANATION` / `GENERAL_KNOWLEDGE`, falling back to `UNKNOWN`.
4. **Q30** (`Give a short summary of: ...`):
   - **Root Cause:** `routeUserInput` only matched `summarize` / `summarise`, missing `"short summary of"` / `"summary of"`. (Also Q29 left `"this text:"` in the summary output.)
5. **Q41** (`Tell me the steps.`):
   - **Root Cause:** `FOLLOW_UP_QUESTION` patterns in `router.ts` did not include `"steps"` / `"tell me the steps"`, falling back to `UNKNOWN`.
6. **Q16** (`Explain gravity in simple words`):
   - **Root Cause:** Timed out / not captured within the 6s UIA wait window during the isolated re-check.

---

## 4. Prioritised Fixes (Recommended for `LUNIP v0.2.2`)

1. **P0 — Fix `research.rs` online search & offline detection:**
   - Replace exact-title-only Wikipedia `page/summary` lookup with Wikipedia Search API (`action=query&list=search`) + summary fetch for the top hit, plus DuckDuckGo `RelatedTopics` / snippet fallback.
   - Distinguish actual network/DNS failure (`offline: true`) from "no search results found" (`offline: false`, honest `"No verified public answer was found for this query."`).
2. **P1 — Expand `router.ts`, `intelligence.ts`, and `knowledge.ts` patterns:**
   - Route `"latest"`, `"news"`, `"today"`, `"current"`, `"who won"`, `"population"` to `NEEDS_RESEARCH` before checking `LOCAL_KNOWLEDGE_BASE`.
   - Recognize comparison queries (`difference between`, `compare`, `vs`) as `EXPLANATION` / `GENERAL_KNOWLEDGE`.
   - Broaden `TEXT_SUMMARIZATION` (`summary of`, `short summary of`, `tl;dr`) and strip `"this text:"` / `"the following:"` prefixes cleanly.
   - Recognize `"tell me the steps"` / `"step by step"` / `"steps"` as `FOLLOW_UP_QUESTION` when `context.lastTopic` exists, and add `steps` content to `LOCAL_KNOWLEDGE_BASE`.
   - Add core CS/AI entries (`neural network`, `api`, `typescript`, `stack`, `queue`, `gravity`) to `LOCAL_KNOWLEDGE_BASE`.
3. **P2 — Minor Branding & UI Polish:**
   - Update hardcoded `v0.1.4` version string in `Settings.tsx` to `v0.2.0` (observed in Q16 UIA dump).
   - Update `WRITE_NOTE` folder name in Rust from `AVESYA Notes` to `LUNIP Notes` (observed in Q45 `activity_logs`).
   - Run an interactive human-speech microphone test session in English, Telugu, and Tenglish with `Continuous Voice Mode` enabled.
