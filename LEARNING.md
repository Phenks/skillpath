# How Skillpath schedules jump-rope practice

**Recommendation.** Space practice across days, use five Leitner-style boxes to decide which learned moves are due, and reserve time for a focus skill. Keep a familiar move in rotation even after months of success. With a short session and many overdue skills, carry the remaining reviews into the next session.

The strongest reason for this choice comes from motor learning. In two experiments with balance and key-press timing tasks, learners who spread their sessions across days performed better on a delayed test. The tests took place 24 hours after practice. This supports spacing across days. It does not establish an optimal month-long jump-rope schedule. [Shea et al., 2000](https://doi.org/10.1016/S0167-9457%2800%2900021-X)

## Choosing a scheduling system

| System | What it needs | How it handles a short session | Assessment for Skillpath |
|---|---|---|---|
| Fixed rotation | Last practice date or a queue position | Pick the least recently practised moves. | Simple baseline for coverage. A shaky Cross waits as long as a reliable Single Bounce. |
| Leitner-style boxes | A box, a due date and the last review day per skill | Prioritize due skills. Hard moves return sooner. | Best fit for three ratings, limited history and a visible maintenance interval. A flashcard queue study also highlights the backlog risk of introducing too many new items. [Reddy et al., 2016](https://arxiv.org/abs/1602.07032) |
| SM-2 | Success count, interval, ease factor and a grade from 0 to 5 | Successful reviews start at 1 and 6 days, then intervals scale with ease. Low scores can trigger same-day retries. | More granular adaptation, but repeated retries compete with the time budget. We'd need a grade mapping and an interval cap. [Original SM-2 specification](https://super-memory.org/english/ol/sm2.htm) |
| FSRS | Ratings and timing to estimate difficulty, stability and recall probability | Rank by estimated recall risk and select a retention target. Defaults work without personal history. | Worth testing once we have consistent first-attempt results. A flashcard recall probability has no established calibration for landing a physical trick. [Algorithm](https://github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm) and [Anki scheduling options](https://docs.ankiweb.net/manual/deck-options) |

## Current implementation

The [scheduler](src/review.ts) and [session planner](src/main.ts) use local calendar days. **1, 3, 7, 14 and 30 days** are product defaults. A new completion starts in the first box. Existing learned skills without a review record enter the due queue immediately.

- **Schwierig** moves the skill back to the first box, due tomorrow.
- **Okay** keeps the current interval.
- **Sehr gut** advances a due skill one box, up to 30 days. Repeating the same move today cannot advance it twice.

For example, learn Boxer Step on Monday and review it on Tuesday. A **Sehr gut** rating makes it due Friday. A **Schwierig** rating on Friday brings it back Saturday. The learned badge and personal record remain intact.

The planner checks prerequisites, chooses a basic warm-up and mixes due reviews with the focus skill. The review queue favors the oldest due dates. The 30-day ceiling controls when a move becomes due. Actual gaps depend on how often you train and how many reviews fit.

## Methods to combine with spacing

**Interleaving.** Let the learner repeat a new move for a short block, switch to another skill, then return to the first move. The planner already mixes blocks. A 2024 meta-analysis found a transfer benefit overall, but the effect in applied settings was small and statistically inconclusive. This supports testing a moderate mix before randomizing every attempt. [Czyż et al., 2024](https://doi.org/10.3389/fpsyg.2024.1377122)

**Analogy cues.** A two-week randomized study of 32 children found better rope-skipping performance with analogy instructions than with explicit instructions. Try an optional cue such as “Land as quietly as a cat.” Generalization to adult freestyle tricks is uncertain. [Tse et al., 2017](https://pubmed.ncbi.nlm.nih.gov/27685604/)

**Learner-controlled feedback.** In a sequencing experiment, learners who chose when to receive feedback performed better on a delayed transfer test. An optional “Show tutorial” after an independent attempt could test a related idea. Watching a video differs from receiving feedback on your own movement. [Chiviacowsky and Wulf, 2002](https://pubmed.ncbi.nlm.nih.gov/12495242/)

## How to evaluate the choice

For a future comparison, pair skills of similar difficulty and assign one in each pair to fixed rotation and the other to adaptive review. Keep practice time comparable. Record whether the first unaided attempt meets the skill goal after the same delay, plus minutes spent, overdue count and longest gap. Compare those results before changing the intervals. A personal best during practice can coexist with poor recall at the next session.
