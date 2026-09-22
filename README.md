# Dorelli Deploy

Zet een statische site of een Node-app online op [Dorelli Cloud](https://dorelli.cloud)
vanuit GitHub Actions. Eén stap in je workflow; de site staat binnen een
minuut op `<naam>.dorelli.cloud`, in Nederland.

```yaml
- uses: dorelli-cloud/action@v1
  with:
    directory: dist
    email: jij@voorbeeld.nl        # alleen bij de eerste publicatie
    deploy-token: ${{ secrets.DORELLI_DEPLOY_TOKEN }}   # daarna
```

## Wat het doet

- **website**: een map met `index.html` wordt gezipt en geüpload.
- **app**: een Node-app (Next, Express, Fastify, Hono, Koa, Nuxt, Remix,
  SvelteKit) wordt op de runner als container gebouwd, naar je eigen
  repository in onze registry gepusht en gestart met een eigen database.
- `plan: auto` kijkt naar `package.json`; zet `plan: website` of `plan: app`
  om dat te overrulen.

Het image wordt nooit op onze server gebouwd; dat is de reden dat dit via
GitHub loopt. Geen PHP, geen Python. Prijzen en grenzen staan op
[dorelli.cloud/pricing](https://dorelli.cloud/pricing); de uitleg per tool op
[dorelli.cloud/deploy](https://dorelli.cloud/deploy).

## Invoer

| Naam | Betekenis |
|---|---|
| `directory` | map met de gebouwde site (website) of de app (app); standaard `dist` of `.` |
| `plan` | `website`, `app` of `auto` |
| `email` | e-mailadres voor de beheerlink, alleen bij de eerste publicatie |
| `slug` | gewenst subdomein |
| `site-id`, `deploy-token` | een bestaande site bijwerken; zet het token in de repository secrets |
| `registry-user`, `registry-token` | app: de registry-toegang uit de eerste publicatie, als secrets |

## Uitvoer

`url` (het adres van de site) en `site-id`.

De bron van deze Action is `.github/actions/dorelli-deploy/` in het platform
van Dorelli Cloud; deze repository is de spiegel die `uses:` ophaalt.
