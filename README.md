# Career Studio

Open [Career Studio](https://jonathanzhuxh.github.io/app_career_studio/) from the private portal.

Select **Obsidian** and add a fine-grained GitHub token with access to only `backup_obsidian` and **Contents: Read-only**. After the first connection, Career Studio reads Markdown from `3-Project/3.2 Career Studio/` each time it opens in that browser. **Sync now** checks for updates manually. Tokens are encrypted with a key derived from the private portal Vault and stored in the current browser.

Obsidian is the source for the career profile, experience, projects, and philosophy. Applications, drafts, and templates stay in the browser. Sync replaces the career records when the Markdown changes and preserves those application materials. Career Studio does not write to GitHub. The existing browser cache keeps the most recently loaded career records available if a sync fails.

**Import Markdown** also accepts a local Obsidian folder containing `profile.md` and optional `experience/`, `projects/`, and `philosophy/` directories. The public framework can be opened locally using `index.html`.
