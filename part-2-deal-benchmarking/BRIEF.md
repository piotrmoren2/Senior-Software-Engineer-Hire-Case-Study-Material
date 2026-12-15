# The exercise

## The situation

Someone on the deal team vibe-coded a benchmarking tool in an afternoon. It shows how a portfolio metric
(leverage, LTV, margin, mark, IRR and so on) has moved quarter by quarter across the fund's book, filtered by
sector, country, fund and so on. It has been useful enough that the team now wants to rely on it, and others
have asked for access. Nobody on the team is a software engineer. **You are the engineer who now owns it.**

## The idea behind the product

The benchmark is **the fund's own book**: one row per deal per quarter, a fixed schema (`data/schema.md`).

- **New deals arrive with that same schema.** An analyst has a new deal, or a new quarter's figures for an
  existing deal, and wants to know where it sits against peers: *is 6.1x leverage with a 450 bps margin
  normal for healthcare, or an outlier?* That is **scoring**.
- **Accepted deals then join the benchmark.** The next deal is scored against a book that now includes the
  last one. The benchmark grows and changes as the fund does. That is **contribution**.

So the tool is a loop: score, review, contribute, and score again against a changed benchmark. Today both
halves exist in their simplest form (`/score` and `/contribute` in `app.py`).

## Two cases to ground your thinking

Please run both in the app as it is today, see what happens, and use them to explain what you chose to do.

**Case 1: score a new deal.** `samples/new_deals_clean.csv` has two deals for the coming quarter. Upload it on
the *Score a deal* page. One is a high-leverage, tightly priced deal; the other is unremarkable. What does the
tool tell the analyst? What would they need in order to *trust* that answer and act on it (the cohort it was
compared to, how many deals are in it, whether "high" is good or bad for this metric)?

**Case 2: someone uploads a messy file and clicks "Add to benchmark".** `samples/new_deals_messy.csv` has the
kinds of problems real uploads have. What happens today? What do you want to happen? Think about what it
costs if bad rows get in, who finds out, and how you would undo it.

## What we are asking you to do

1. **Structure and improve it.** Take the code to where you would be comfortable having a team build on it.
   You decide what to change and what to leave alone, and you should be able to say why. We are interested in
   engineering judgement more than volume: look and feel for these users, architecture, and the design
   choices you make (and the ones you consciously defer). You do not need to build everything you can think of.

2. **Management and team**: Showcase how you will enable offshore developers and other team members 
   to contribute. For a new feature, new addition to schema, new data coming in, what would the build and test 
   process be. Think beyond code: delivery and deployment, data, quality and trust, the user experience, 
   and how the team runs it day to day. This can be by describing how you upgraded an existing part of the code,
   on the backend, or how you add a new feature.
   
## Important Notes

Please do not overemphasize the results themselves. You can modify or add to the underlying data if it helps you tell 
a particular story, but the focus here is on software engineering tracks and bringing underlying numbers to life.

