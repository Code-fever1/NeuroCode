# Repository admin steps

This change cannot turn on branch protection or create a GitHub Projects board. Both need a repository admin on https://github.com/Code-fever1/NeuroCode. The conventions they should enforce are in `CONTRIBUTING.md` and in SRS v1.9 section 5.7 and section 5.1.

## Protect `main`

1. Open the repository on GitHub.
2. Settings → Rules → Rulesets, or Settings → Branches if the repository still uses classic protection.
3. Add a ruleset (or branch protection rule) for the default branch `main`.
4. Require a pull request before merging.
5. Require at least 1 approving review. The author should not be the only approver. The SRS asks for a teammate other than the author.
6. Require status checks to pass. Select the CI job **Lint, test and package** for Ubuntu, Windows, and macOS once those checks have run on a pull request. The workflow file is `.github/workflows/ci.yml`.
7. Block direct pushes to `main`.
8. Do not allow force pushes or deletions.
9. Save the ruleset.

After that, the only way onto `main` is a squash merge of a reviewed pull request whose CI is green. The SRS also says to delete the feature branch after the merge. That can be the repository setting "Automatically delete head branches".

## Create the Projects board

1. On the repository, open Projects → New project.
2. Choose a Board layout. The SRS columns are **To Do**, **In Progress**, **Testing**, and **Done**. Add a separate Backlog view (Table layout) for the ordered product backlog.
3. Add custom fields: Story points (number), Sprint (single select, Sprint 1 through Sprint 16), Epic (single select, EP-01 through EP-09), Focal person (text).
4. Create issues from `.github/ISSUE_TEMPLATE/` for each story (label `story`), enabler (label `enabler`), and bug (label `bug`). The templates ask for the US or EN id.
5. Put Sprint 4's US-04 and US-07 on the board. Their current status is in `sprint-4-status.md`. Sprints 1 to 3 can be filed as closed issues if the team wants the board to show them as Done, after the pull request for this change is merged and the Product Owner accepts the demonstration.
6. Link each pull request to its issue with `Closes #n` in the pull request body.

Issue templates and the pull request template are already in the repository. They do not require admin rights.

## What this change does not do

- It does not create GitHub issues or a Projects board, because the local environment may not have permission to manage the organisation project.
- It does not change branch protection.
- It does not add the four team members as reviewers. An admin invites collaborators and sets the code owners if the team wants a `CODEOWNERS` file.
- It does not publish a `.vsix` release. SRS release tags start at `v0.1.0` at the end of Sprint 8.
