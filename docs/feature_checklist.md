# Feature Checklist

## Capture And Import

- [ ] Share to app import for PDFs and images.
  - Start with Android share target.
  - Reuse the existing `createReceiptBatch` pipeline.
  - Add iOS support later when TestFlight/native distribution is in place.

- [ ] Guided receipt camera.
  - Start with a custom camera screen and receipt-shaped framing overlay.
  - Keep auto edge detection/cropping as a later native document-scanner upgrade.

## Core Engagement

- [ ] Item history page.
  - Show times bought, average price, cheapest purchase, most expensive purchase, stores, and receipts containing the item.
  - Link item highlights and item rows into this page.

- [ ] Item-aware search.
  - Searching an item name should surface receipts containing that item.
  - Later, add item result rows such as `Milk`, `Bought 6 times`, `Average GBP 1.84`.

- [ ] Better receipt detail summary.
  - Add a compact top summary with total, date, store, top items, category, source, and attention flags.

## Review And Cleanup

- [ ] Expand the review queue.
  - Missing purchase date.
  - Missing total.
  - Incomplete retailer.
  - Duplicate review.
  - Failed processing.

- [ ] Retry failed processing.
  - Retry failed batch.
  - Retry failed receipt.
  - Keep showing clear failure reasons.

## Trust And Organization

- [ ] Source badges.
  - Show whether a receipt came from camera, photo library, PDF/document picker, Gmail, or upload.

- [ ] Category correction.
  - Show category on receipt detail.
  - Let the user correct it.
  - Reflect corrected categories in dashboard totals.

