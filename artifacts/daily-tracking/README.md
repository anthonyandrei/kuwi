# Daily tracking review

## Baseline

Built from `e12e71f`. Chromium passed the sample ledger journey at 390×844 and 1440×900, including a full persistent-profile close and reopen with the server stopped. The [before screenshots](before/) cover Home, entry, Activity, correction, Wallet, transfer, Budgets, and the offline result.

- Logging worked from the plus button. On the phone, the initial Home action depended on recognizing that icon. The entry form put the wallet choices ahead of the amount and put the category below the form summary. Home announced that the expense saved. I opened Wallet and Budgets to check the effects.
- Activity was behind an unlabeled history icon in Recent activity. Opening an expense loaded the account’s transaction history. A second action opened the editor, and saving returned to that history.
- Transfer required opening a specific account in Wallet. It showed exchange-rate instructions for a PHP-to-PHP transfer. Saving returned to the source account without a receipt for the amount moved or the destination balance.
