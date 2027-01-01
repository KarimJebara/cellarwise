# Cellarwise design notes

**Who and what for:** someone cataloguing and checking household food on a phone and a laptop. The job is
"what do we have, where is it, what should we eat first, and add what I just bought". This is a tool you use every day, so it
should disappear into the task: large, calm, legible, familiar.

## Direction: a cold-store world
- **Neutrals** are cool and slightly green (`#F1F4F2` ground, `#15231F` ink), not the cream-and-terracotta default.
- **Each place has its own tone**: fridge teal, freezer ice blue, cellar umber, pantry wheat. Tone answers "where".
- **Warm colours answer "how soon"**: red (past), solid orange (today), amber (1-3 days), yellow (this week). Always paired with words.
- **One memorable element:** the square days-left badge. Everything else stays quiet (hairline rows, no shadows except the sheet).
- **Type:** Figtree (variable, self-hosted), one family, 1.2 scale. 16px base on phones, 17px on a laptop. Numerals are tabular.
- **Phone density:** a list row is about 64px so Today fits on one screen (4 items and all places on a 360x700 phone). Laptop keeps more room.
- **Motion:** only in response to a tap (the sheet slides in, toasts fade). Nothing animates on load. Reduced motion is respected.
- **Shape:** different radii by role (chips pill, controls 14, groups 20, sheet 28) instead of one radius everywhere.

## Rules we hold to
- Tap targets are at least 48px (rows are 64px on a phone). Primary actions are sticky on phones.
- Destructive or stock-changing actions offer **Undo**, using Grocy's own transaction undo.
- No modals for tasks that do not need them; the item sheet is the one exception.
- Item names come from the database, so text is only ever inserted as text nodes, never as HTML.
- Copy names the action ("Used 1", "Add 2 to Fridge"), errors say what happened and what to do.

## How this was checked
Principles were adapted from published frontend and interface design guidance (workspace-style direction, an "operate" and
"craft floor" checklist). The built UI was then checked with an automated design detector and alignment measurement on live
pages at phone and laptop sizes (320, 360, 390 and 1440px), WCAG contrast calculations, a large-text reflow test, and manual
review. That drove concrete fixes: contrast on the days-left badge and bar labels, the 320px reflow, visible focus, a 16px
minimum text size, and 3:1 edges on controls. A code review and a security review covered the rest. Nothing from any
external design tooling is bundled in this repo.
