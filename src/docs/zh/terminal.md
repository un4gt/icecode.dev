---
title: 终端与 Git
description: 在项目终端核对工作目录、分支和文件状态。
---

## 定位仓库

打开项目终端，在 Git 仓库中执行以下命令。检查输出的根目录是否与当前项目一致，尤其留意本地与远端的同名目录。

> git rev-parse --show-toplevel

## 检查分支

查看当前分支和简明状态。标记为 `??` 的文件尚未被 Git 跟踪。

> git status --short --branch

## 核对暂存内容

以下命令显示已暂存的差异。检查它是否只包含准备提交的改动。未暂存的差异可使用 `git diff` 单独查看。

> git diff --cached
