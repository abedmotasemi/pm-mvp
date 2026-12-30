# The Project Management web app

## Business Requirements

This project is building a Project Management App. Key features:
- A user can create an account, sign in, and change their name and password
- An administrator can add users, deactivate them, reset passwords and grant administrator access
- A user can have multiple Kanban boards, and can rename, copy, archive and delete them
- A board can be shared with other users as editors or viewers, and its ownership transferred
- The Kanban board has fixed columns that can be renamed
- The cards on the Kanban board can be moved with drag and drop, and edited
- Cards have a priority, due date, labels, assignee, checklist and comments
- Cards with a due date are shown on a calendar
- Cards can be filtered on a board and searched across boards, and "My work" lists the cards assigned to the user
- Each board has an activity log, and a report that can be downloaded as CSV
- Edits that two people make at the same time are merged
- There is an AI chat feature in a panel above the board; the AI is able to create / edit / move one or more cards

## Limitations

This runs locally (in a docker container), so there is no HTTPS or email. Anyone who can reach it can register, unless `PM_ALLOW_REGISTRATION=false` is set in .env.

The first administrator is 'user' with the password 'password'. Change it on the Account page.

## Technical Decisions

- NextJS frontend
- Python FastAPI backend, including serving the static NextJS site at /
- Everything packaged into a Docker container
- Use "uv" as the package manager for python in the Docker container
- Use OpenAI for the AI calls. An OPENAI_API_KEY is in .env in the project root
- Use `gpt-4.1-mini` as the default model (override with OPENAI_MODEL)
- Use SQLLite local database for the database, creating a new db if it doesn't exist
- Start and Stop server scripts for Mac, PC, Linux in scripts/

## Status

The MVP (parts 1-10 of docs/PLAN.md) and part 11, which adds accounts, multiple shared boards and richer cards, are built.

## Color Scheme

- Accent Yellow: `#ecad0a` - accent lines, highlights
- Blue Primary: `#209dd7` - links, key sections
- Purple Secondary: `#753991` - submit buttons, important actions
- Dark Navy: `#032147` - main headings
- Gray Text: `#888888` - supporting text, labels

## Coding standards

1. Use latest versions of libraries and idiomatic approaches as of today
2. Keep it simple - NEVER over-engineer, ALWAYS simplify, NO unnecessary defensive programming. No extra features - focus on simplicity.
3. Be concise. Keep README minimal. IMPORTANT: no emojis ever
4. When hitting issues, always identify root cause before trying a fix. Do not guess. Prove with evidence, then fix the root cause.

## Working documentation

All documents for planning and executing this project will be in the docs/ directory.
Please review the docs/PLAN.md document before proceeding.