---
title: Terminal and Git
description: Check the working folder, branch and file status in the project terminal.
---

## Locate the repository

Run this command inside the Git repository in the project terminal. Compare the returned root with the project path, especially when local and remote folders have similar names.

> git rev-parse --show-toplevel

## Check the branch

Show the branch and a short status report. Files marked `??` are untracked.

> git status --short --branch

## Inspect staged changes

Review the staged diff and make sure it only includes changes you intend to commit. Use `git diff` separately to see unstaged edits.

> git diff --cached
