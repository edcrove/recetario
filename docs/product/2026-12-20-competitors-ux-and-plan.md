# Recetario — competitors, design/UX study and plan (2026-12-20)

Outcome of the audit loop on branch `fix/audit-loop-2026-12`: where Recetario stands against the
apps people already use, what the design/UX study found and fixed, and what is left, in order.

## 1. Competitor comparison (verified 2026-12-20)

Every cell checked against a primary source (official site, help center, App Store listing,
project docs), numbered below. ✓ has · ~ partial (why) · ✗ absent (evidence) · ? unverifiable
after two searches · "nl" = left out of the official feature list (weak evidence of absence).
Paprika 3 became Paprika 4 (free + Premium) in Nov 2026.

| Capability                  | Paprika 4            | Mela                       | Mealie                      | Tandoor                | Samsung Food                  | Plan to Eat         | AnyList                        | KptnCook                  | Cookpad                      | Recipe Keeper          | **Recetario**                        |
| --------------------------- | -------------------- | -------------------------- | --------------------------- | ---------------------- | ----------------------------- | ------------------- | ------------------------------ | ------------------------- | ---------------------------- | ---------------------- | ------------------------------------ |
| URL import                  | ✓[1]                 | ✓[6]                       | ✓[8]                        | ✓[14]                  | ✓[17]                         | ✓[21]               | ✓[26]                          | ✗ curated only [28]       | ✓ Premium for unlimited [31] | ✓[33]                  | ✓ via agent (MCP)                    |
| Photo/OCR import            | ~ Premium [2]        | ~ book scan [5]            | ✓ needs AI provider [8]     | ✓ AI [15]              | ✓ handwritten [17]            | ✓[23]               | ✗[26]                          | ✗ nl                      | ✓ handwritten [30]           | ✓ handwritten [32]     | ✗                                    |
| Share sheet / extension     | ~ in-app browser [1] | ✓[5]                       | ~ bookmarklet [8]           | ?                      | ✓[17]                         | ✓ clipper [21]      | ✓[26]                          | ✗ nl                      | ✓[31]                        | ✓[33]                  | ✗                                    |
| Recipe photos               | ✓[1]                 | ✓[5]                       | ✓[10]                       | ✓[14]                  | ✓[17]                         | ✓[23]               | ✓[24]                          | ✓[29]                     | ✓[30]                        | ✓[32]                  | ✗                                    |
| Offline                     | ✓[1]                 | ✓[5]                       | ~ list only [10]            | ~ cached [16]          | ?                             | ✓[22]               | ?                              | ?                         | ?                            | ✓[33]                  | ✗                                    |
| Cook mode / awake / timers  | ✓[1][2]              | ✓[6]                       | ~ no timers documented [10] | ~ timers [15]          | ~ Food+ [17][19]              | ✓[21][22]           | ✓[25]                          | ✓[28][29]                 | ?                            | ~ no timers [33]       | ✓                                    |
| Scaling / unit conversion   | ✓/✓[2]               | ~[6]                       | ✓/~[9]                      | ✓/✓[16]                | ~ Food+[17]                   | ✓/✓[23]             | ✓/✗[26]                        | ✓/?[29]                   | ?                            | ✓/✓[33]                | ✓/✓                                  |
| Meal planner                | ✓[1]                 | ✓ Calendar [6]             | ✓[8]                        | ✓[14]                  | ✓[17]                         | ✓[21]               | ✓[24]                          | ~ Premium [28]            | ✓[30]                        | ✓[33]                  | ✓                                    |
| List by aisle               | ✓[1]                 | ~ Reminders [5]            | ✓[8]                        | ✓[13]                  | ?                             | ✓[21]               | ✓[25]                          | ✓[29]                     | ?                            | ✓[33]                  | ✓                                    |
| Pantry with expiry          | ✓[3][4]              | ✗ nl                       | ✗[8]                        | ~ no expiry [14]       | ~ use-by dates [18]           | ✗[22]               | ✗[26]                          | ~ no expiry [29]          | ~ search only [30]           | ✗[33]                  | ✓                                    |
| Nutrition with goals        | ~ no goals [2]       | ✗[5]                       | ~ no goals [11]             | ~ no daily goals [14]  | ✓ daily [17]                  | ✓ macros [22]       | ✗[26]                          | ~ goals [29]              | ✗ nl                         | ~ no goals [33]        | ✓ per day and per meal               |
| Household roles             | ~ no roles [3]       | ~ all edit [5]             | ✓[8]                        | ✓[12]                  | ~ shared lists [17]           | ~ shared login [21] | ~ no roles [27]                | ~ paid [29]               | ✗[30]                        | ~[33]                  | ✓ owner/admin/member/viewer          |
| Allergy warnings per person | ✗                    | ✗                          | ✗                           | ✗ recipe property [16] | ~ avoided in suggestions [18] | ✗                   | ✗                              | ~ account exclusions [28] | ✗ filters [30]               | ✗                      | ✓ incl. diners without account       |
| Export / backup             | ✓[3]                 | ✓[11]                      | ✓[10]                       | ✓[11]                  | ?                             | ✓ web [23]          | ~ one at a time [26]           | ?                         | ?                            | ✓[34]                  | ✓ JSON (this branch)                 |
| Platforms                   | native [1]           | Apple only [5]             | PWA [10]                    | PWA                    | native+web [17]               | native+web [21]     | native+web [25]                | native [28]               | native [30]                  | native+web [32]        | PWA (this branch)                    |
| Price (USD)                 | free; $14.99/yr [2]  | $6.99 + $14.99 once [6][7] | free                        | free / €4.99/mo [14]   | free; $59.99/yr [17]          | $49/yr [21]         | free; $14.99/yr household [25] | €39.99/yr [28]            | free; Premium [30]           | free; $19.99 once [33] | free, self-hosted (~US$5/mo Railway) |

**What is genuinely Recetario's:** allergy warnings per person at the table, including diners
without an account (nobody documents this; Samsung Food comes closest); nutrition targets per
meal; pantry, suggestions and shopping wired together; Rioplatense language; agent-first import.
Pantry with expiry (Paprika, Samsung Food) and daily nutrition goals (Samsung Food, Plan to Eat)
are not unique.

**Table stakes missing (how many of the 10 have it):** recipe photos (10/10), share-sheet import
(7/10 full), photo/handwritten import (7/10, 3 with handwriting), offline (4/10 full).

**UX patterns worth copying:** tap a time in a step to start a timer (Paprika); cook mode with
screen kept on and lock-screen timers (Mela); the plan generates the list (Plan to Eat, Mealie);
use-it-up suggestions from what expires (Samsung Food).

Sources: [1] paprikaapp.com · [2] apps.apple.com/us/app/-/id1303222868 · [3] paprikaapp.com/help/mac ·
[4] trmnl.com/recipes/paprika-groceries-pantry-500937 · [5] mela.recipes/help ·
[6] apps.apple.com/us/app/id1548466041 · [7] apps.apple.com/us/app/mela-recipe-manager/id1568924476 ·
[8] mealie.io/documentation/getting-started/features · [9] newreleases.io (Mealie v3.13.0) ·
[10] cooklang.org/blog/40-mealie-review (competitor-written) · [11] docs.tandoor.dev/features/import_export ·
[12] docs.tandoor.dev/system/permissions · [13] docs.tandoor.dev/features/shopping · [14] tandoor.dev ·
[15] newreleases.io (Tandoor 2.0.0) · [16] newreleases.io (Tandoor 1.5.0) · [17] apps.apple.com/us/app/id1133637674 ·
[18] news.samsung.com/za (IFA 2024, snippet only) · [19] samsung.com/us/explore/brand/samsung-food ·
[21] plantoeat.com/pricing · [22] learn.plantoeat.com/help/app-release-notes ·
[23] learn.plantoeat.com/help/export-your-recipe-book · [24] anylist.com/complete ·
[25] apps.apple.com/us/app/anylist-grocery-shopping-list/id522167641 · [26] help.anylist.com/topics/recipes ·
[27] help.anylist.com/articles/share-recipes-meal-plan · [28] kptncook.com/plans ·
[29] apps.apple.com/us/app/kptncook-recipes-cooking/id795495986 · [30] apps.apple.com/us/app/cookpad-recipe-app/id585332633 ·
[31] blog.cookpad.com (recipe import) · [32] recipekeeperonline.com · [33] apps.apple.com/us/app/recipe-keeper/id974683711 ·
[34] docs.recipesage.com (Recipe Keeper import, third-party).

## 2. Design and UX study

Three UX/visual audits on screenshots of every screen (phone and desktop, light and dark) plus the
code, using Nielsen's heuristics and WCAG 2.1 AA, then 18 further audit rounds on the whole product.

Fixed on this branch:

- **Allergy information is visible where planning happens:** home cards, week menu chips, picker
  and Heladera say what and for whom ("⚠️ Huevo (Sofi)"); failed loads say "sin revisar" instead of
  looking safe.
- **Navigation without dead ends:** "‹ Inicio" when a screen is opened from a link; back links fall
  back to a parent; recipe errors distinguish "not found" from "no connection" with a retry.
- **Week menu:** range label, opens at today, empty meals collapse to quick-add chips, every dish
  opens (view / cook), housemates' dishes read-only with an explanation.
- **Cook flow:** sticky 48px "Cocinar" bar; the rating sheet can be cancelled.
- **Accessibility:** 44px touch targets; light `inkSoft`, `terracottaSoft`, `sage` and the fat
  value darkened to pass AA; allergy badges carry accessibility labels; inputs capped at the API's
  limits; silent failures (household creation) now notify.
- **Installable app** with manifest and icons; updates reach phones on next open.

Dedicated visual-identity review against the "Cocina cálida" spec (2026-12-20): about 70%
faithful — the warm palette and serif/sans pairing land; structure, imagery and cook mode did not.
Fixed after that review:

- **Cook mode is warm-black in both themes** with serif step text at 30px, as the spec asks.
- **One solid CTA per screen:** "Nueva receta" stays terracotta; Menú, ¿Qué cocino?, Compras and
  the menu's shopping-list button are quiet outlined buttons (sage was being used against its
  meaning).
- **Allergy UI has its own tokens:** `allergen`/`allergenSoft`/`allergenInk` (red, as the spec
  reserves red for allergens and destructive actions; `danger` red still marks errors, deletions
  and the timer-done alert), used by the allergy pill, the recipe
  warning and Heladera; amber stays for cautions, and the config delete action no longer
  borrows the allergy look.

Open design debt (MENOR): two header systems, no bottom tab bar (library in the account menu,
"Compras" off-screen on small phones), text-only recipe cards, desktop week as one column,
jargon ("taxonomía"), disabled buttons by opacity, no type/spacing scale (20 font sizes, 15 radii),
emoji as icons, Fraunces not bundled, plain empty states, no dish-type placeholders for cards.

## 3. Plan for what is left

| #   | What                                                                                                      | Why                                                | Who                                                               |
| --- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------- |
| 1   | Deploy API + DB on Railway, then the app ([railway.md](../deploy/railway.md), [pwa.md](../deploy/pwa.md)) | Nothing reaches the family until it runs somewhere | Ed (accounts, secrets)                                            |
| 2   | Database backups with a tested restore                                                                    | Family recipes in one place                        | Scripts + tested restore done (backups.md); Ed turns on snapshots |
| 3   | A family member installs it unaided from pwa.md                                                           | The story's real verification                      | Family                                                            |
| 4   | Recipe photos (storage + upload + cards)                                                                  | Top table-stakes gap; makes lists scannable        | Done: photo by link (c5124372); upload waits for storage          |
| 5   | Bottom tab bar + one header system                                                                        | Fixes most remaining UX debt at once               | Done (D-2026-12-20-5)                                             |
| 6   | Share-sheet import (PWA share target → agent import)                                                      | How people actually save recipes                   | Done (D-2026-12-20-3)                                             |
| 7   | Tap a time in a step to start its timer (several timers already run at once)                              | Best-in-class cook mode                            | Done: a step naming a time gets its timer                         |
| 8   | Offline read of recipes and the week's list                                                               | Kitchens and supermarkets have bad signal          | Done on web (D-2026-12-20-4)                                      |

Allergy detection stays name-based by design (the app says so): new vocabulary should keep coming
from real recipes the family adds, with a regression test per word.
