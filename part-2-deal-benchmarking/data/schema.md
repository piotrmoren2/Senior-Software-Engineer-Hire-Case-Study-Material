# Benchmark schema

One row per deal per quarter-end. `deal_id` + `quarter` is the natural key. Blank means "not reported".

| Column | Type | Meaning / units |
|---|---|---|
| `deal_id` | text | Deal identifier (`D0001`...; new deals use `N...`) |
| `company` | text | Borrower name (invented) |
| `fund` | text | `Fund A` to `Fund E` |
| `quarter` | date | Quarter-end, `YYYY-MM-DD` |
| `sector` | text | One of 8 sectors |
| `country` | text | Country of the borrower |
| `security_type` | text | `Senior`, `Unitranche`, `Subordinated`, `Mixed` |
| `covenant` | text | `Full`, `Loose`, `Cov-lite`; blank if not recorded |
| `risk_category` | int | 1 (above expectation) to 5 (default) |
| `carrying_value_eur` | number | Fund's carrying value, EUR |
| `ebitda_eur_m` | number | Borrower EBITDA, EUR millions |
| `ev_eur_m` | number | Enterprise value, EUR millions |
| `leverage` | number | Debt / EBITDA, in turns (x) |
| `ltv` | number | Loan-to-value, as a decimal (0.45 = 45%) |
| `ev_ebitda` | number | EV / EBITDA, in turns (x) |
| `mark` | number | Price, % of par (98.5 = 98.5) |
| `gross_moc` | number | Gross multiple on invested capital (x) |
| `gross_irr` | number | Gross IRR, as a decimal (0.085 = 8.5%) |
| `oid` | number | Original issue discount, as a decimal |
| `margin_bps` | number | Cash margin over base rate, basis points |
| `all_in_bps` | number | All-in rate, basis points |
| `yield` | number | Yield, as a decimal |
| `floor_bps` | number | Base-rate floor, basis points |
