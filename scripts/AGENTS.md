# Scripts Agent Notes

## Scope

This folder contains OS-specific scripts to start and stop the Dockerized app directly using Docker CLI.

## Current scripts

- start-mac.sh
- stop-mac.sh
- start-linux.sh
- stop-linux.sh
- start-windows.ps1
- stop-windows.ps1

## Script behavior expectations

1. Start scripts build the image first, then replace one container with a stable name. A failed build must leave the running app alone.
   They publish the port on 127.0.0.1 only, and exit with an error if the app does not become healthy.
2. Stop scripts remove that container safely if it exists.
3. Scripts should work from any launch location by resolving project root from script path.
4. Scripts should use .env when present.
5. Keep scripts minimal and deterministic.
6. Start scripts mount local data/ into /app/data so SQLite persists across restarts.