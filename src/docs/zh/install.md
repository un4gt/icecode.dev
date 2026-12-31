---
title: 下载安装
description: 获取安装包，核对文件并启动桌面端。
---

## 选择安装包

从同一个发行版本下载安装包和 `SHA256SUMS`。GitHub 与 CNB 提供相同文件时，可以任选一个来源。Nightly 是预览版本。

[前往下载中心 ↗](/download/)

## Windows

在 PowerShell 中进入下载目录，执行以下命令。将输出的 SHA-256 与校验文件中同名文件的值逐位比对。一致后，双击 `IceCode-win-Setup.exe` 并按向导安装。

> Get-FileHash .\IceCode-win-Setup.exe -Algorithm SHA256

## Linux

在下载目录校验文件，确认所选文件显示 `OK`。如果校验失败，请重新下载。

> sha256sum --check --ignore-missing SHA256SUMS

选择 AppImage 时，赋予执行权限并启动。使用 DEB、RPM 或 Arch 包时，交给对应的系统包管理器安装。

> chmod +x IceCode.AppImage && ./IceCode.AppImage

## Linux Server

独立服务端归档内含 Web 前端。部署前请查阅发行文档，确认运行环境和数据目录。升级前停止服务端进程并备份工作区。

[查看发行文档 ↗](https://github.com/un4gt/ice-code/blob/main/RELEASE.md)

[Web 连接指南 ↗](/docs/web/)
