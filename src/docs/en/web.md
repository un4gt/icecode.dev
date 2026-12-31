---
title: Web setup guide
description: ICE Code Web connects your browser to your own Desktop app or standalone Server. Your projects and agents keep running in their original environment.
---

## Choose how to connect

These steps apply to `v0.8.4-nightly.20261229.26.1`. Choose Desktop or a standalone Linux Server based on where your project runs.

### Using Desktop

Open ICE Code Desktop on the computer that hosts your project. To connect from another device on a trusted local network, first enable **Network access** under **Sharing & access** and select an address that device can reach.

Go to **Settings → Sharing & access → Authorized clients → Create link**. Choose the environment to share and the permissions to grant. Copy the complete link or scan the QR code with the device you want to connect. Keep Desktop running while you work.

### Using a standalone Linux Server

Download and extract the Linux Server package. It includes the web client, so you can use it without Desktop. The server listens on `127.0.0.1` by default.

**For a browser on the server itself**, run `./ice-server` from the extracted directory. Copy the complete link from the `pairingUrl` line in the terminal.

**For a browser on another computer**, you can forward the port over SSH. To use port 8321, run `./ice-server --port 8321` from the extracted directory on the server. Keep the printed `pairingUrl` handy.

On the computer running your browser, run `ssh -N -L 127.0.0.1:8321:127.0.0.1:8321 user@host`. Replace `user@host` with your SSH username and server address. Keep the SSH tunnel open and use the original link exactly as the server printed it.

[Linux Server installation ↗](/en/docs/install/#linux-server)

## Pair your browser

Paste the complete pairing link into the browser’s address bar and open it. If you already opened it by scanning the QR code, skip this step.

**The link and QR code are valid for one use within 15 minutes of creation.** Device authorization has a separate duration. Once paired, check the environment and project path before continuing your conversation.

Never submit a pairing link or token to the public website. Keep links, tokens and QR codes out of public logs and screenshots.

## Troubleshoot the connection

If the link has expired or has already been used, get a new one from your own Desktop app or Server. For a local network connection, check **Network access** and the selected address. For SSH, check that the tunnel is still open and the forwarded port matches the server’s listening port.
