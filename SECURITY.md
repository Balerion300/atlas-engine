# Reporting a security issue

Use the repository’s **Security → Report a vulnerability** option when available. If it is unavailable, contact the repository owner privately or open a public issue asking for a private reporting channel. Keep the details of the issue out of that public request.

Include the revision, operating system, browser or Node version, likely impact and minimal steps using an invented world. Remove credentials, private URLs, map files and identifying paths. The current development branch is the target for fixes during the release candidate period.

## Trust boundaries

- Run only trusted adapters and build scripts. They are programs with your local privileges. Review SVG, external media and package sources before building. The SVG exporter and tile baker assume trusted artwork.
- Treat the resulting site as public to anyone who can read its files. Hidden layers, alternate dates, unplaced notes, coordinates and illustrations can be recovered. Build a separate distribution pack with only the intended data.
- Use a fresh output directory. Review every file before hosting it. Custom media and off-site links can make third-party requests. A copied local view link may include a filesystem path.
- The example style importer is a restricted demonstration for colours and drawing choices. Do not execute arbitrary uploaded packs or use this engine as an unattended conversion service for untrusted input.
