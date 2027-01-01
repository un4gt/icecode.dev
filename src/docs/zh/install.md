---
title: 下载安装
description: 选择 Desktop、独立 Server 或 Android 安装包，并核对校验和。
---

## 选择安装包

从同一个发行版本下载安装包和校验文件。Desktop 和 Server 使用 `SHA256SUMS`，Android 使用 `SHA256SUMS.txt`。GitHub 与 CNB 提供相同文件时，可以任选一个来源。Nightly 是预览版本。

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

## Android

在下载中心展开 Android 安装文件列表。大多数手机和平板选择 `arm64-v8a`，32 位 ARM 设备选择 `armeabi-v7a`，x86_64 模拟器选择 `x86_64`。

核对 APK 的 SHA-256 后打开文件安装。保持电脑上的 ICE Code 在线，在「设置 → 共享与访问 → 已授权客户端」创建配对链接。用 ICE Code Mobile 扫码或粘贴链接，核对电脑地址后点「确认连接」。

[下载 Android 版 ↗](/download/#android)
