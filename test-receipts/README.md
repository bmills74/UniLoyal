# Synthetic Receipt Test Pack

Generated receipts for testing upload, OCR, dashboard month navigation, category reporting, and the Insights item price tracker.

## Intended Tracker Demo

Search for:

- `Semi Skimmed Milk`
- `Milk`

The pack contains milk purchases across Tesco, Sainsbury's, and Morrisons from June 2025 through May 2026.

## Expected Milk Prices

| File | Store | Date | Milk Item | Price |
| --- | --- | --- | --- | --- |
| `2025-06-08_tesco.png` | Tesco | 08/06/2025 | Semi Skimmed Milk 2L | 1.55 |
| `2025-07-12_sainsburys.png` | Sainsbury's | 12/07/2025 | Semi Skimmed Milk 2L | 1.60 |
| `2025-08-03_morrisons.png` | Morrisons | 03/08/2025 | Semi Skimmed Milk 2L | 1.58 |
| `2025-09-17_tesco.png` | Tesco | 17/09/2025 | Semi Skimmed Milk 2L | 1.64 |
| `2025-10-05_sainsburys.png` | Sainsbury's | 05/10/2025 | Semi Skimmed Milk 2L | 1.69 |
| `2025-11-21_morrisons.png` | Morrisons | 21/11/2025 | Semi Skimmed Milk 2L | 1.72 |
| `2025-12-14_tesco.png` | Tesco | 14/12/2025 | Semi Skimmed Milk 2L | 1.75 |
| `2026-01-09_sainsburys.png` | Sainsbury's | 09/01/2026 | Semi Skimmed Milk 2L | 1.78 |
| `2026-02-02_morrisons.png` | Morrisons | 02/02/2026 | Semi Skimmed Milk 2L | 1.76 |
| `2026-03-18_tesco.png` | Tesco | 18/03/2026 | Semi Skimmed Milk 2L | 1.82 |
| `2026-04-11_sainsburys.png` | Sainsbury's | 11/04/2026 | Semi Skimmed Milk 2L | 1.86 |
| `2026-05-06_morrisons.png` | Morrisons | 06/05/2026 | Semi Skimmed Milk 2L | 1.89 |
| `2026-05-10_tesco_shoes_decoy.png` | Tesco | 10/05/2026 | Whole Milk 2L | 1.91 |
| `2026-05-14_sainsburys_extra.png` | Sainsbury's | 14/05/2026 | Semi Skimmed Milk 2L | 1.88 |

## Notes

- These are artificial receipts created for development testing.
- They use clear receipt-like text so OCR should extract retailer, date, total, currency, and items.
- Totals include other grocery lines so dashboard/category summaries have more texture than a single-item receipt.
