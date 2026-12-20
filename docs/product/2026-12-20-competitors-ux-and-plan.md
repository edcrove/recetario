# Recetario — competitors, design/UX study and plan (2026-12-20)

Outcome of the audit loop on branch `fix/audit-loop-2026-12`: where Recetario stands against the
apps people already use, what the design/UX study found and fixed, and what is left, in order.

## 1. Competitor comparison

Compared: Paprika 3, Mela, Mealie, Tandoor, Samsung Food, Plan to Eat, AnyList, KptnCook,
Cookpad, Recipe Keeper (sources: App Store listings, vendor sites, selfhosting.sh, AlternativeTo;
prices vary by country). ✓ has · ~ partial/paid · ✗ no · ? unconfirmed.

| Capability                      | Paprika | Mela   | Mealie | Tandoor | Samsung Food | Plan to Eat | AnyList | KptnCook | Cookpad | Recipe Keeper | **Recetario**            |
| ------------------------------- | ------- | ------ | ------ | ------- | ------------ | ----------- | ------- | -------- | ------- | ------------- | ------------------------ |
| Import from URL                 | ✓       | ✓      | ✓      | ✓       | ✓            | ✓           | ~       | ~        | ✓       | ✓             | ✓ (agent via MCP)        |
| Import from photo/OCR           | ?       | ✓      | ✗      | ~       | ?            | ?           | ?       | ✗        | ✓       | ✓             | ✗                        |
| Share sheet / browser extension | ✓       | ✓      | ?      | ?       | ✓            | ✓           | ✓       | ✗        | ✓       | ✓             | ✗                        |
| Recipe photos                   | ✓       | ✓      | ✓      | ✓       | ✓            | ✓           | ✓       | ✓        | ✓       | ✓             | ✗                        |
| Offline                         | ✓       | ✓      | ~      | ~       | ?            | ?           | ✓       | ?        | ?       | ✓             | ✗                        |
| Cook mode / keep awake / timers | ✓       | ✓      | ?      | ?       | ✓            | ?           | ?       | ✓        | ?       | ~             | ✓                        |
| Scaling / unit conversion       | ✓       | ✓      | ✓      | ✓       | ✓            | ✓           | ✓       | ✓        | ?       | ✓             | ✓                        |
| Meal planner                    | ✓       | ✓      | ✓      | ✓       | ✓            | ✓           | ✓       | ✓        | ✗       | ✓             | ✓                        |
| Shopping list by aisle          | ✓       | ~      | ✓      | ✓       | ?            | ✓           | ✓       | ?        | ✗       | ✓             | ✓                        |
| Pantry with expiry              | ✓       | ✗      | ✗      | ~       | ~            | ✗           | ✗       | ✗        | ✗       | ✗             | ✓                        |
| Nutrition with goals            | ?       | ✗      | ~      | ~       | ✓            | ?           | ✗       | ~        | ✗       | ?             | ✓ (day and meal targets) |
| Household sharing with roles    | ✗       | ~      | ✓      | ✓       | ✓            | ?           | ✓       | ?        | ✗       | ✓             | ✓                        |
| Allergy warnings per person     | ✗       | ✗      | ✗      | ✗       | ~            | ✗           | ✗       | ?        | ✗       | ✗             | ✓                        |
| Export / backup                 | ?       | ?      | ?      | ?       | ?            | ?           | ?       | ✗        | ✗       | ~             | ✓ (JSON, this branch)    |
| Installable on phones           | native  | native | PWA    | PWA     | native       | native      | native  | native   | native  | native        | ✓ PWA (this branch)      |

**Where Recetario is genuinely different:** per-person allergy warnings for everyone at the table
(diners without accounts included), pantry-aware suggestions and shopping, nutrition targets per
meal, cooking history with ratings, Rioplatense language throughout, agent-first import.

**Table stakes still missing, most expected first:** recipe photos, import from the phone's share
sheet, offline, photo/handwritten-recipe import.

**UX patterns worth copying:** tap a time in a step to start a timer (Paprika); several recipes
in cook mode, timers on the lock screen (Mela); the plan generates the list, drag-and-drop planner
(Plan to Eat, Mealie); use-it-up suggestions from what expires (Samsung Food).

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

Open design debt (MENOR): two header systems, no bottom tab bar (library in the account menu,
"Compras" off-screen on small phones), text-only recipe cards, desktop week as one column,
jargon ("taxonomía"), disabled buttons by opacity.

## 3. Plan for what is left

| #   | What                                                                                                      | Why                                                | Who                             |
| --- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ------------------------------- |
| 1   | Deploy API + DB on Railway, then the app ([railway.md](../deploy/railway.md), [pwa.md](../deploy/pwa.md)) | Nothing reaches the family until it runs somewhere | Ed (accounts, secrets)          |
| 2   | Database backups with a tested restore                                                                    | Family recipes in one place                        | Ed + agent                      |
| 3   | A family member installs it unaided from pwa.md                                                           | The story's real verification                      | Family                          |
| 4   | Recipe photos (storage + upload + cards)                                                                  | Top table-stakes gap; makes lists scannable        | Agent, needs a storage decision |
| 5   | Bottom tab bar + one header system                                                                        | Fixes most remaining UX debt at once               | Agent                           |
| 6   | Share-sheet import (PWA share target → agent import)                                                      | How people actually save recipes                   | Agent                           |
| 7   | Tap-a-time step timers, several timers at once                                                            | Best-in-class cook mode                            | Agent                           |
| 8   | Offline read of recipes and the week's list                                                               | Kitchens and supermarkets have bad signal          | Agent                           |

Allergy detection stays name-based by design (the app says so): new vocabulary should keep coming
from real recipes the family adds, with a regression test per word.
