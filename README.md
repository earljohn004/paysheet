# Finance Tracker

A browser-only copy of a monthly bills sheet, in PHP and SGD.

- Rows are bills, grouped into Fixed (Singapore, Philippines) and Other Spending.
- Singapore rows are entered in SGD. Philippines rows are entered in PHP and converted to SGD with the rate at the top (live rate from open.er-api.com, or type your own).
- Click the dot on a row to mark it paid (dark grey). White means pending.
- The CC Installments tab sums active installments into a line in the Fixed section.
- Nothing is stored. A refresh starts over.

## Develop

```
npm install
npm run dev
npm run build   # output in dist/, served from /paysheet/
```
