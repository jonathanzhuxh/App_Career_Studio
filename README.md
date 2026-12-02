# Career Studio

Open [Career Studio](https://jonathanzhuxh.github.io/app_career_studio/) from the private portal.

The workflow in the private `backup_obsidian` repository reads `3-Project/3.2 Career Studio/` and publishes only `obsidian-data.enc.json` to this public repository. The browser unlocks the encrypted archive using the private portal Vault. Applications, drafts, and templates remain in the browser. Changes to source notes are made in Obsidian.

## Initial configuration

1. In the private `backup_obsidian` repository, set `CAREER_STUDIO_TOKEN` as an Actions secret. The fine-grained token needs **Contents: Read and write** on the destination `app_career_studio` repository.
2. Sign in to Career Studio, open **Obsidian**, and select **Download encryption configuration**. Upload the generated `obsidian-key.json` to the root of this repository. The file includes the public encryption key and a private key encrypted by the private portal Vault.
3. Run **Sync Career Studio encrypted archive** on the `main` branch of `backup_obsidian`. Future changes inside the Career Studio folder trigger the workflow automatically.

## Write-back from Maintain pages

To commit changes directly back to `jonathanzhuxh/backup_obsidian` (`3-Project/3.2 Career Studio/`) when clicking **Save** or **Delete** in Maintain pages (`Basic Info`, `Professional Profile`, `Experience`, `Projects`, `Philosophy`):

1. Create a GitHub Fine-Grained Personal Access Token scoped **only** to `jonathanzhuxh/backup_obsidian` with **Contents: Read and write**.
2. Open **Obsidian** in the Career Studio header and paste the token under **Write-back to Obsidian**. The token is encrypted with a key derived from your private portal Vault before it is stored.
3. **Multi-device (optional, recommended):** also give the same token **Contents: Read and write** on `jonathanzhuxh/app_career_studio`. The encrypted token is then saved as `write-token.enc.json` in this repository, and every other device (Mac, iPad, iPhone) picks it up automatically after signing in. Without that permission the token stays on the current device only. *Clear* removes the shared copy as well.

Only encrypted files belong in this repository. **Import Markdown** remains available for a local Obsidian folder containing `profile.md` and optional `experience/`, `projects/`, and `philosophy/` directories.

## Shared encryption

Key derivation and the archive format are shared with Private History and Newspaper via `/private/envelope.js` on the portal site.
