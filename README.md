# Core Framework, self-hosted

Run your own copy of [Core Framework](https://github.com/CoreBunch/Core-Framework), the open-source visual CSS framework and design-token builder, on your own computer. This project adds a **library**: save as many frameworks as you like in a Supabase database and open them again later.

> The Core Framework editor is made by CoreBunch. This repo is an unofficial setup that packages it with a library page and a database.

![The Core Framework editor with a sample framework open](docs/editor.png)

![The library page listing four sample frameworks](docs/library.png)

## What you get

- **The library**, at http://localhost:4340: create, rename, duplicate, delete and open frameworks.
- **The editor**: the real Core Framework editor, with nothing in its code patched.
- **A database browser**, at http://localhost:4341 (Supabase Studio).

Everything listens on your own computer only. There is no sign-in, so don't expose it to the internet as it is.

## Set up

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/), open it and wait until it says it's running.
2. Get the files: download the zip from the [latest release](https://github.com/ti-mak/core-framework/releases/latest), or clone the repo:

   ```bash
   git clone https://github.com/ti-mak/core-framework.git
   ```

3. In a terminal, go into the folder and start it:

   ```bash
   ./scripts/start.sh
   ```

4. Open http://localhost:4340 and click **New framework**. Use the editor's **Save changes** button to store your work.

The first start downloads and builds everything, which takes about 5 minutes. It also creates a `.env` file with random passwords for your copy.

The start script needs Bash and OpenSSL, which macOS and most Linux systems already have. I haven't tested it on Windows.

## Stop or delete

```bash
docker compose stop
```

Stops it and keeps your frameworks. It starts again with Docker Desktop if you haven't stopped it.

```bash
docker compose down -v
```

**Deletes the database and every saved framework.**

## How it fits together

| Service | What it is |
| --- | --- |
| `app` | nginx, serving the library page at `/` and the editor at `/editor/`. The editor is built from the upstream repo at a fixed commit (`CF_COMMIT` in `app/Dockerfile`). It passes only `/rest/v1/frameworks` through to the database API |
| `db` | Supabase Postgres. `supabase/init/90-frameworks.sql` creates the `frameworks` table |
| `rest` | PostgREST, Supabase's REST API |
| `meta`, `studio` | Supabase Studio, for browsing the data |

The editor runs in its built-in embed mode. The library page sends it the saved project (`cf-embed-load-preset`), the editor sends changes back (`cf-push`), and the page saves them and confirms (`cf-push-response`).

## Update the editor

Change `CF_COMMIT` in `app/Dockerfile` to a newer Core Framework commit and run `./scripts/start.sh` again. Saved projects are kept.

## Licence

The files I wrote here are [MIT](LICENSE). Core Framework is MIT, © David Babinec / CoreBunch; its licence ships at `/editor/LICENSE.txt`. The Supabase images and `supabase/init/99-roles.sql` are Apache-2.0.
