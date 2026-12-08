# Core Framework (self-hosted)

Your own copy of [Core Framework](https://github.com/CoreBunch/Core-Framework), the open-source visual CSS framework and design-token builder, running in Docker, with a **Supabase** database so you can keep many frameworks, save them and open them again.

- **App:** http://localhost:4340: the frameworks library. Open one to edit it in the Core Framework editor.
- **Database browser:** http://localhost:4341 (Supabase Studio, `frameworks` table).

Both only listen on this computer (127.0.0.1); there is no sign-in.

## Start and stop

You need Docker Desktop, open and running.

```bash
./scripts/start.sh          # first run builds everything (a few minutes) and creates .env with random secrets
docker compose stop         # stop (your frameworks are kept)
docker compose down -v      # stop AND delete the database (all frameworks)
```

The containers restart on their own when Docker Desktop starts.

## How it fits together

| Service | What it is |
| --- | --- |
| `app` | nginx serving the library page (`app/public`) at `/` and the Core Framework editor at `/editor/`, built from the upstream repo at a pinned commit (`CF_COMMIT` in `app/Dockerfile`). It also proxies `/rest/v1/frameworks` to the database API, and nothing else. |
| `db` | Supabase Postgres. `supabase/init/90-frameworks.sql` creates the `frameworks` table on first start. |
| `rest` | PostgREST, Supabase's REST API. |
| `meta`, `studio` | Supabase Studio for browsing the data. |

The editor runs unchanged in its built-in **embed mode** (the same way coreframework.com and the WordPress plugin host it): the library page sends it the saved project (`cf-embed-load-preset`, or onboarding for a new one), and the editor's **Save changes** sends the project back (`cf-push`), which the page stores in Supabase and confirms (`cf-push-response`). Nothing in the upstream code is patched.

Each row in `frameworks`: `id`, `name`, `preset` (the editor's project JSON), `colors` (a few colours for the list), `created_at`, `updated_at`.

## Updating Core Framework

Change `CF_COMMIT` in `app/Dockerfile` to a newer commit of https://github.com/CoreBunch/Core-Framework, then `./scripts/start.sh`. Saved projects are kept; the editor migrates older projects itself.

## Licences

Core Framework is MIT licensed (© David Babinec / CoreBunch); its licence ships at `/editor/LICENSE.txt`. Supabase images and `supabase/init/99-roles.sql` are Apache-2.0.
