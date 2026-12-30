"""Slows down password guessing. Counts are in memory, so a restart clears them."""

import time

MAX_FAILURES = 10
WINDOW_SECONDS = 15 * 60
# Username -> times of recent failed sign-ins
FAILURES: dict[str, list[float]] = {}


def is_blocked(username: str) -> bool:
    cutoff = time.time() - WINDOW_SECONDS
    return sum(failed_at > cutoff for failed_at in FAILURES.get(username, [])) >= MAX_FAILURES


def record_failure(username: str) -> None:
    now = time.time()
    for name in [name for name, times in FAILURES.items() if times[-1] <= now - WINDOW_SECONDS]:
        FAILURES.pop(name, None)
    FAILURES[username] = [*FAILURES.get(username, [])[-MAX_FAILURES:], now]


def clear(username: str) -> None:
    FAILURES.pop(username, None)
