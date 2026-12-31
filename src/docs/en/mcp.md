---
title: MCP configuration
description: Connect trusted tools to agents that support MCP.
---

## Choose a server

The Model Context Protocol (MCP) gives agents access to external tools. Check which server types your agent supports and review the files and data the server needs.

## Configure the connection

Follow the agent’s MCP instructions to add the server’s startup command or endpoint. A local process must run in the agent’s environment. Use its credential store and keep secrets out of conversations and repositories.

## Verify tools

Ask the agent to list its tools and compare the result with the permissions you granted. If a tool is missing, check the service status, executable path and permissions.

> List the MCP tools available in this conversation and explain their purpose without calling them.
