---
title: Code review
description: Compare the diff and verification results with the task.
---

## Inspect files

Open a changed file in the workspace and read its Git diff. Check the file list first, then read additions and removals in context.

## Identify earlier changes

Compare the files with the Git status from before the task. This command summarizes unstaged changes to tracked files. It excludes new untracked files and staged changes.

> git diff --stat

## Verify results

Follow your project’s instructions to run relevant checks. Share failures and expected behavior in the original conversation, then review any fixes. Stage or commit only after you have verified the diff.

[Use the terminal and Git ↗](/en/docs/terminal/)
