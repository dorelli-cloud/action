# Dorelli Deploy

Put a static site or a Node app online with [DIR Hosting](https://dirhosting.nl),
which runs on [Dorelli Cloud](https://dorelli.cloud), from GitHub Actions. One step in your workflow; within a minute the site is on
`<name>.dorelli.cloud`, in the EU.

```yaml
permissions:
  contents: read
  id-token: write                  # the run proves itself which repository it comes from

steps:
  - uses: actions/checkout@v7
  - uses: dorelli-cloud/action@v1
    with:
      api: https://dirhosting.nl   # DIR Hosting; without it the site goes to Dorelli Cloud itself
      directory: dist
      email: you@example.com       # only for the first publication
      site-id: ${{ vars.DORELLI_SITE_ID }}   # after that; not a secret
```

All messages, errors and the run summary are in English.

`@v1` always runs the latest release. Every release also has its own tag, starting
at `v1.0.0`, and that tag never moves. Use one, such as
`dorelli-cloud/action@v1.0.0`, if you want to decide yourself when to update.

## Without a deploy token

With `permissions: id-token: write` the Action asks GitHub Actions for an id
token (OpenID Connect) and publishes with it. The first publication binds the
site to your repository; every next run from that repository updates the site
without a secret. So there is nothing to keep and nothing to renew.

Already have a site with a deploy token? Add `id-token: write` and
`bind-github: true` in the step, and let one run with the token go: the Action
sends the id token along and the platform binds the site. After that the
secret can go, and so can `bind-github`. Without `bind-github: true` a run with
a deploy token changes nothing about the site, and without `id-token: write`
the deploy token simply keeps working
(`deploy-token: ${{ secrets.DORELLI_DEPLOY_TOKEN }}`). If the keys of GitHub
cannot be fetched for a moment while you bind, the run still publishes and the
summary says the binding was skipped; the next run tries again.

Keep the workflow on `on: push` to `main` and avoid `pull_request_target`: the
platform trusts every run from your repository (it does not check the branch
or the trigger), so a workflow that also runs for pull requests from strangers
lets them publish your site. Runs that start with `pull_request_target`,
`issues`, `issue_comment`, `discussion` or `discussion_comment` are refused by
the platform anyway. If you renew the deploy token in your portal, the binding
goes with it; the next run with the new token and `bind-github: true` binds
again.

## What it does

- **website**: a folder with `index.html` is zipped and uploaded.
- **app**: a Node app (Next, Express, Fastify, Hono, Koa, Nuxt, Remix,
  SvelteKit) is built as a container on the runner, pushed to your own
  repository in our registry and started, with a database of its own when
  it uses one (see the input `database`).
  The registry details from the first publication stay needed as secrets:
  they are for `docker push`, not for our API. In a private repository they
  are in the artifact `dorelli-secrets` of the run for one day after the first
  publication. In a public repository the Action puts no artifact and no token
  in the summary, because anyone can see those there: create the registry
  password in your portal, tab Agents. If the first run there had no
  `id-token: write`, the site is not bound and a deploy token is needed:
  create it in your portal too, and bind the site with one run as above, with
  the token and `bind-github: true`.
- `plan: auto` looks at `package.json`; set `plan: website` or `plan: app` to
  override that.

The image is never built on our server; that is why this goes through GitHub.
No PHP, no Python. Prices and limits are on
[dorelli.cloud/pricing](https://dorelli.cloud/pricing); the explanation per tool
on [dorelli.cloud/deploy](https://dorelli.cloud/deploy).

## Inputs

| Name | Meaning |
|---|---|
| `directory` | folder with the built site (website) or the app (app); default `dist` or `.` |
| `plan` | `website`, `app` or `auto` |
| `email` | email address for the management link, only for the first publication |
| `slug` | the subdomain you want |
| `site-id` | update an existing site; not a secret |
| `deploy-token` | needed when the site is not bound to this repository, or the job has no `permissions: id-token: write`; put it in the repository secrets |
| `bind-github` | `true` binds an existing site with a deploy token to this repository (one run is enough); default `false` |
| `registry-user`, `registry-password` | app: the registry access from the first publication, as secrets |
| `port` | app: the port your app listens on (default 3000) |
| `location` | app, first publication: the city where it runs, a code from [/api/locations](https://dorelli.cloud/api/locations) such as `aws:ap-northeast-1`; a place we are not in yet we set up for you, with a database there, which takes a little longer. Empty: Dorelli chooses, in the EU |
| `database` | app, first publication: `auto` (default) gives your app a database when your repository uses a database library such as pg, Prisma, Drizzle or Knex, or reads `DATABASE_URL`, and also when in doubt; `true` always, `false` never. Without one you can add a database later on the page of your app in the portal |
| `secrets` | app: secrets for your container, one `NAME=value` per line; see below |
| `api` | API address. `https://dirhosting.nl` for a site on DIR Hosting: it runs in the EU, and `location` is refused there (`choice_not_on_dir_hosting`). Otherwise only change it to run against a test environment |

## Outputs

`url` (the address of the site), `site-id` and `plan`.

The source of this Action is `.github/actions/dorelli-deploy/` in the Dorelli
Cloud platform; this repository is the mirror that `uses:` fetches.

## Secrets for an App

Give the step a `secrets` block, one `NAME=value` per line, with the value from
your repository secrets (`API_KEY=${{ secrets.API_KEY }}`). The Action masks
every value in the log and sends them along with the PUT; the platform only
puts them on the secrets of the container (`lib/app-secrets.ts`). From the
second publication on; `PORT`, `DATABASE_URL`, `POSTGRES_URL`, `REDIS_URL`,
`STORAGE_CONNECTION_STRING` (also with a suffix) and `DORELLI_*` belong to the
platform. At most 20 per app; only in an Azure location. Only use values from
`secrets.*`: a value from `vars` or an output is already in the log before the
Action masks it. A value of several lines is not possible.
