# Daily tracking review

## Baseline

Built from `e12e71f`. Chromium passed the sample ledger journey at 390×844 and 1440×900, including a full persistent-profile close and reopen with the server stopped. The [before screenshots](before/) cover Home, entry, Activity, correction, Wallet, transfer, Budgets, and the offline result.

- Logging worked from the plus button. On the phone, the initial Home action depended on recognizing that icon. The entry form put the wallet choices ahead of the amount and put the category below the form summary. Home announced that the expense saved. I opened Wallet and Budgets to check the effects.
- Activity was behind an unlabeled history icon in Recent activity. Opening an expense loaded the account’s transaction history. A second action opened the editor, and saving returned to that history.
- Transfer required opening a specific account in Wallet. It showed exchange-rate instructions for a PHP-to-PHP transfer. Saving returned to the source account without a receipt for the amount moved or the destination balance.

## Changes

| Journey | Revised flow |
| --- | --- |
| Log an expense | Home has a labeled **Log expense** button. The form leads with the amount and shows Cash, PHP, and the category. The save confirms the expense and the new Cash balance beside the new Activity row. |
| Correct the amount | Activity is in the main navigation. **Edit** opens the original amount and shows its wallet, category, and date. Account, category, date, and note are still editable. The correction returns to Activity with the new amount and balance. |
| Transfer between accounts | Start from Wallet or from **Add transaction**. The form previews the direction, amount, and fee above the date and note. The receipt names both accounts and confirms their resulting balances. |

At desktop widths, Home places balances and spending beside recent activity. Wallet keeps account groups and places their cards side by side. Budget cards give the remaining amount more weight. The original Kuwi koala now has shaded fur, a sage bandana, glossy eyes, and pink inner ears. It sits inside the Home balance card and peeks above Wallet and Budgets navigation. Reduced motion disables the greeting animation.

The first independent reviewer verified the ledger and offline reopen at both sizes. They tried Add transaction first for a transfer, scrolled past optional fields to reach the preview, and counted 17 Tabs from the edited amount to Save. The revised flow addresses those three points directly.

The second review caught that Home could briefly show the new receipt above the old totals. The receipt now appears with the refreshed ledger. A posted expense in Activity opens its editor from either the row or its Edit action.

[Phone after](after/chromium-390-home.png) · [desktop after](after/chromium-1440-home.png) · [koala on Home](after/chromium-390-koala-home.png) · [Wallet peek](after/chromium-390-koala-wallet.png) · [Budgets peek](after/chromium-390-koala-budgets.png)

## Sample ledger

| Verified event | Cash | Reserve | Food remaining |
| --- | ---: | ---: | ---: |
| ₱125.50 Food expense | ₱874.50 | ₱200.00 | ₱374.50 |
| Original expense changed to ₱150.00 | ₱850.00 | ₱200.00 | ₱350.00 |
| ₱100.00 transfer, no fee | ₱750.00 | ₱300.00 | ₱350.00 |
| Full offline reopen | ₱750.00 | ₱300.00 | ₱350.00 |
