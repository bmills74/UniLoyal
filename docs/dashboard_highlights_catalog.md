# Dashboard Highlights Catalog Idea

## Goal

Split dashboard highlights into two clear layers:

- **Month Highlights**: change with the selected month in the home hero.
- **Spending Patterns**: cover a rolling multi-month range and refresh over time so the dashboard does not feel static.

## Month Highlights

These insights should answer: "What stood out in the selected month?"

Potential examples:

- Biggest receipt in the selected month.
- Most visited store in the selected month.
- Top spending category in the selected month.
- Most bought item in the selected month.
- Highest single item price in the selected month.
- Spend compared with the previous month.
- New store first seen in the selected month.
- Category spike compared with the user's usual pattern.

## Spending Patterns

These insights should answer: "What is interesting about my habits over time?"

Default range: **last 12 months**.

Possible future range controls:

- 3 months
- 6 months
- 12 months
- All time

Potential examples:

- Usual price for a repeat item.
- Biggest price rise against the user's usual price.
- Best recent deal against the user's usual price.
- Most visited store.
- Most frequently bought item.
- Month with the highest fuel spend.
- Average receipt value by store.
- Store loyalty, such as percentage of grocery spend at one retailer.
- Repeat purchase cadence, such as buying an item about every 24 days.
- Day-of-week shopping pattern.
- Category with the most consistent spend.
- Retailer where average basket size is trending up.

## Catalog Model

Build a catalog of possible insight generators rather than hard-coding one fixed list.

Each catalog item could define:

- `id`
- `section`: month or pattern
- `category`: price, habit, anomaly, saving, store, category, attention
- `period`: selected month, rolling range, or all time
- `minDataRequired`
- `priorityScore`
- `freshnessScore`
- `lastShownAt`
- `title`
- `body`
- `linkTarget`, such as receipt, search filter, item, category, or store

## Rotation Strategy

Avoid purely random rotation. Choose a small set of high-signal insights each day.

Suggested daily mix:

- One price or saving insight.
- One habit insight.
- One store or category insight.
- One attention insight when relevant.

The scoring should prefer insights that are:

- Based on enough data.
- Recently changed.
- Not shown too often.
- Actionable or surprising.
- Relevant to the currently selected month when shown in Month Highlights.

## Open Questions

- Should the pattern range be configurable immediately, or default to 12 months until there is enough usage?
- Should insight dismissal affect future ranking?
- Should "usual price" use simple average, median, or a trimmed average?
- Should cross-month insights include incomplete/current month data?
- Should daily rotation happen locally or be persisted per user?
