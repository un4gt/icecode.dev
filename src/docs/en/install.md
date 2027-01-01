---
title: Installation
description: Choose and verify a package for Desktop, standalone Server or Android.
---

## Choose a package

Download the installer and checksums from the same release. Desktop and Server use `SHA256SUMS`. Android uses `SHA256SUMS.txt`. Use GitHub or CNB when both list the file. Nightly builds are previews.

[Go to downloads ↗](/en/download/)

## Windows

Run the command below in your download folder in PowerShell. Compare the SHA-256 with the entry for the same file in the checksum list. If they match, double-click `IceCode-win-Setup.exe` and follow the installer.

> Get-FileHash .\IceCode-win-Setup.exe -Algorithm SHA256

## Linux

Verify the files in the download folder. Check that the selected file shows `OK`. Download it again if verification fails.

> sha256sum --check --ignore-missing SHA256SUMS

For AppImage, grant execute permission and start the app. For DEB, RPM or Arch packages, use your system’s package manager.

> chmod +x IceCode.AppImage && ./IceCode.AppImage

## Linux Server

The standalone server archive includes the web client. Check the release guide for environment and data directory details. Stop the server and back up the workspace before upgrading.

[Read the release guide ↗](https://github.com/un4gt/ice-code/blob/main/RELEASE.md)

[Web setup guide ↗](/en/docs/web/)

## Android

Open the Android installer menu on the downloads page. Choose `arm64-v8a` for most phones and tablets, `armeabi-v7a` for 32-bit ARM devices, or `x86_64` for x86_64 emulators.

Verify the APK’s SHA-256 checksum, then open the file to install it. Keep ICE Code running on your computer and create a pairing link under **Settings → Sharing & access → Authorized clients**. Scan the QR code or paste the link in ICE Code Mobile, check the computer’s address and confirm the connection.

[Download for Android ↗](/en/download/#android)
