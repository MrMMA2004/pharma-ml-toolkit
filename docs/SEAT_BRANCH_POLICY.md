# Seat-branch policy (the absorb-when-quiet contract)

This is the working policy the automated firings and the owner's
own sessions follow for branches in `MrMMA2004/pharma-ml-toolkit`.
It exists because the repo has multiple concurrent authoring
sessions ("seats") pushing feature branches, and an unspoken rule is
how the r781 absorb war produced its one corruption class (the
ci.yml conflict-marker block that went dark for a day).

## The rules

1. **main is the only durable home.** Everything of value lands on
   `main` (via direct push for the firings, via PR for seats whose
   tooling prefers it). No branch is a place where work lives
   long-term.
2. **Seat branches are short-lived.** A branch that goes
   **~40+ minutes without a new tip** is considered quiet and the
   next firing absorbs it into `main` as a **true merge** (real
   merge commits, never squash — the history must stay honest about
   provenance), then deletes the ref.
3. **Active seats are left standing.** A branch whose tip moved in
   the last ~40 minutes belongs to a session still writing;
   absorbing it mid-flight betrays the authoring session. The census
   step of each firing re-checks tip timestamps before absorbing.
4. **No `arena/*` branches.** The arena pattern (long-lived parallel
   experiment branches) is prohibited; experiments ride feature
   branches under the same absorb-when-quiet contract, or land as
   capabilities behind flags.
5. **Every merge is verified.** The firing that absorbs a seat runs
   the touched lanes (pytest/vitest per the touched tree) and heals
   the seat's WIP self-inconsistencies at the merge — the r781
   precedent: duplicate exports, unpinned rewords and unregistered
   capabilities get fixed in the merge commit, not shipped.
6. **Conflict markers never ride to main.** The
   `workflow-self-heal` sentry (`.github/workflows/workflow-self-heal.yml`,
   r782) strips any that slip through, but the policy is to resolve
   them in the branch before merging. A workflow file with
   unresolved markers fails its own CI lane.
7. **Branch names carry their date**: `feat|fix|work/<topic>-YYYY-MM-DD`
   so the census can age them mechanically.

## The absorb procedure (per firing)

```
1. git fetch origin --prune
2. for each branch != main:
     - tip age >= 40 min  → candidate
     - merge --no-ff into main (resolve conflicts, keeping BOTH sides'
       substance where the union is correct; run the touched gates)
     - git push origin --delete <branch>
3. already-contained branches (tip reachable from main) → delete the ref only
```

## The census

A daily read-only census (the `branch-census` lane, r782) lists every
branch with its tip age, so a seat that quietly died is visible in
the Actions summary instead of rotting. It reports only — the
absorbs themselves stay with the authenticated firings.

## Why true merges

Squash merges erase the seat's intermediate history and make the
"which seat contributed what" ledger unanswerable; the worklog's
round entries cross-reference real merge SHAs. A true merge also
keeps a conflict's resolution reviewable in the merge commit itself.
