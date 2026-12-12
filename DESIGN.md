---
name: Kuwi Grove
description: Personal finance on phones and desktop browsers
colors:
  paper: "#FBFCF6"
  surface: "#FFFFFF"
  ink: "#142E21"
  muted: "#556B61"
  soft: "#EAF1E4"
  divider: "#DDE6DC"
  lime: "#A6F370"
  forest: "#173F2D"
  focus-ring: "#245B3E"
  focus-inner: "#FFFFFF"
  dark-paper: "#101D17"
  dark-surface: "#162820"
  dark-ink: "#F3F7EF"
  dark-muted: "#AFC9BB"
  dark-soft: "#23382E"
  dark-divider: "#304339"
  dark-lime: "#AFE694"
  dark-forest: "#234839"
typography:
  balance:
    fontFamily: "system-ui, sans-serif"
    fontSize: "32px"
    fontWeight: 720
    lineHeight: 1.28
    letterSpacing: "-0.055em"
  section:
    fontFamily: "system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 700
  body:
    fontFamily: "system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
  secondary:
    fontFamily: "system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 500
rounded:
  control: "12px"
  action: "16px"
  panel: "20px"
  pill: "34px"
spacing:
  tight: "6px"
  small: "12px"
  regular: "16px"
  gutter: "21px"
  large: "24px"
components:
  button-primary:
    backgroundColor: "{colors.lime}"
    textColor: "{colors.ink}"
    rounded: "{rounded.action}"
    height: "54px"
  spending:
    backgroundColor: "{colors.forest}"
    textColor: "{colors.surface}"
    rounded: "{rounded.panel}"
---

## Overview

Grove is the design for the Next.js app. [PRODUCT.md](PRODUCT.md) records the
accepted direction and what each app supports today. Use the [responsive
prototype](prototypes/grove-hills.html) to try the layouts with sample data.
The scene controls above the prototype belong to the preview only.

Home answers “What do I have?” first. Net worth gets the largest type. Keep
the last few transactions close enough to check a save without opening
Activity. In an entry form, the amount takes priority.

## Colors

Use paper behind content, surface for the desktop side panels and floating
navigation, and soft for quiet controls. Forest holds the spending chart.
Reserve lime for the main action, the selected category and chart emphasis.
Provider colors belong on account cards and logos.

Follow device appearance until the user picks Light or Dark. Use the dark
tokens together. Keep dark ink from the light palette on lime buttons.
Pair color with a sign, label or selected state. A budget past its limit
shows the amount over, even when the progress bar is full.

## Typography

Use system fonts with tabular numerals. Scale the desktop balance up to
46px and section titles to 19px. Use 14px for activity rows and 12px for
dates and account names. Keep amounts right aligned and intact. Let long
names wrap before shrinking a balance. Show the currency alongside each
total and separate currencies as defined in [Net worth](GLOSSARY.md#language).

## Layout

On phones, use one column with about 21px of side padding. Put the account
cards in a horizontal strip. Keep the four labeled destinations and the
add button within thumb reach. Leave space to scroll the final row clear
of navigation. Expense entry takes the full screen.

At 1024px and wider, the prototype uses three columns up to 1480px overall.
The left column takes 20% (220 to 280px) for navigation and account balances.
The right takes 29% (328 to 390px) for expense entry. The center uses the
remaining width. Show the account list once, in the sidebar. Keep the
expense draft when switching between overview, history and account views.
On short screens let panels scroll so Save remains reachable.

## Elevation & Depth

Separate desktop columns with a one-pixel divider. Keep transaction rows
flat. Reserve the soft shadow for floating phone navigation. In the Home
illustration, layer hills behind water and eucalyptus branches. Keep the
balance on clear sky.

## Shapes

Use 12px corners on navigation items, 16px on primary actions and 20px
on the spending panel. Use circles for the add button and familiar icon
controls. Keep tap targets at least 44px where possible and show a visible
focus outline for keyboard users.

## Components

### Accounts and activity

Preserve the chosen provider logo when a nickname changes. Show credit as
owed or signed debt. Exclude credit limits from net worth. Group Activity
by date and let a row open its details. Keep transfers out of spending.

### Expense entry

Show the expression above the result. Support keyboard input and the keypad.
Keep the source account, current balance and recent categories visible.
Give the save action a specific label. Confirm a save only after it succeeds.
Leave the draft intact on failure and explain the next action near the field.

### Budgets

Pair each category illustration with its name. Label the remaining amount
or overage. Place the elapsed-time marker on the same scale as spending
and explain it once per view. Use the actual budget cycle for both values.

### Kuwi and motion

[Canopy](prototypes/kuwi-canopy.svg) greets the user on Home. Use
[Sprout](prototypes/kuwi-koala.svg) at icon size and the [painted
portrait](prototypes/kuwi-welcome.png) for the first welcome. Keep blue-gray
fur, cream ears, peach cheeks, green leaves and a yellow satchel across sizes.

Use a brief wave on greeting, a small nod after a save and a cheerful pose
for a completed goal. Keep idle movement slow. For reduced motion, use still
poses and static scenery. Keep every confirmation readable without animation.

## Do's and Don'ts

- Keep balances private across the sidebar, chart, lists and entry panel
  when the user hides amounts.
- Keep the account, category and date editable without clearing an amount.
- Avoid scolding expressions or language when someone spends money.
- Keep weather and mascot effects away from form controls and figures.
