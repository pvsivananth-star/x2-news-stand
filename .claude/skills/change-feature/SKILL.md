---
name: change-feature
description: Add, change or refactor an app feature - find callers, state the behaviour delta, edit in the right layer, test, check.
argument-hint: <feature or file> <desired change>
---

# change-feature

Change: `$ARGUMENTS`. Rules: `AGENTS.md`; layers: `architecture.md`.

1. **Locate**: `rg -n "<symbol>" app src`, then read only the hits (offset/limit). For behaviour, read only the matching section of
   `requirements.md` (`rg -n '^#' requirements.md`).
2. **State the delta** in 3-6 bullets: old and new behaviour, affected callers, stored data and settings.
   Stop for the owner's OK when it changes layers or service contracts, stored data formats or dependencies, removes something
   from the screen, or contradicts `requirements.md` or `architecture.md`.
3. **Refactor only**: run the tests first; never refactor on red. Behaviour and public signatures stay the same.
4. **Edit** in the right layer:

   | Change | Place |
   |---|---|
   | Pure logic (rank, dedupe, categorize, summarize) | `src/domain/` |
   | Network, RSS, article text, translation | `src/services/` |
   | Settings and stored state (`.web.ts` = browser version) | `src/state/` |
   | Feeds | `feeds.json`, `src/config/feeds.ts` |
   | Screens; parts, colours, fonts | `app/`; `src/components/` (`palette.ts`, `typography.ts`) |

5. **Test**: add or update the `*.test.ts` next to changed logic.
6. **Check**: skill `check-app`. Update `requirements.md` or `architecture.md` when the approved change alters what they say.
