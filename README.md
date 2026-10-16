# Dorelli Deploy

Zet een statische site of een Node-app online op [Dorelli Cloud](https://dorelli.cloud)
vanuit GitHub Actions. Eén stap in je workflow; de site staat binnen een
minuut op `<naam>.dorelli.cloud`, in Nederland.

```yaml
permissions:
  contents: read
  id-token: write                  # de run bewijst zelf uit welke repository hij komt

steps:
  - uses: actions/checkout@v7
  - uses: dorelli-cloud/action@v1
    with:
      directory: dist
      email: jij@voorbeeld.nl      # alleen bij de eerste publicatie
      site-id: ${{ vars.DORELLI_SITE_ID }}   # daarna; geen secret
```

## Zonder deploy-token

Met `permissions: id-token: write` vraagt de Action een id-token van GitHub
Actions (OpenID Connect) en publiceert daarmee. De eerste publicatie bindt
de site aan je repository; elke volgende run uit die repository werkt de
site bij zonder secret. Er is dus niets te bewaren en niets te vernieuwen.

Heb je al een site met een deploy-token? Zet `id-token: write` erbij en
`bind-github: true` in de stap, en laat één run met het token draaien: de
Action stuurt het id-token mee en het platform bindt de site. Daarna kan het
secret weg, en `bind-github` ook. Zonder `bind-github: true` verandert een
run met deploy-token niets aan de site, en zonder `id-token: write` blijft
het deploy-token gewoon werken (`deploy-token: ${{ secrets.DORELLI_DEPLOY_TOKEN }}`).
Zijn de sleutels van GitHub even niet op te halen terwijl je bindt, dan
publiceert de run gewoon en zegt de samenvatting dat de binding is
overgeslagen; de volgende run probeert het opnieuw.

Houd de workflow op `on: push` naar `main` en vermijd `pull_request_target`:
het platform vertrouwt elke run uit je repository (de tak en de aanleiding
controleert het niet), dus een workflow die ook draait voor pull requests van
vreemden laat hen je site publiceren. Runs die beginnen met
`pull_request_target`, `issues`, `issue_comment`, `discussion` of
`discussion_comment` weigert het platform sowieso. Vernieuw je het
deploy-token in je portaal, dan gaat de binding mee weg; de volgende run met
het nieuwe token en `bind-github: true` bindt opnieuw.

## Wat het doet

- **website**: een map met `index.html` wordt gezipt en geüpload.
- **app**: een Node-app (Next, Express, Fastify, Hono, Koa, Nuxt, Remix,
  SvelteKit) wordt op de runner als container gebouwd, naar je eigen
  repository in onze registry gepusht en gestart met een eigen database.
  De registry-gegevens uit de eerste publicatie blijven nodig als secrets:
  die zijn voor `docker push`, niet voor onze API. In een privé repository
  staan ze na de eerste publicatie één dag in het artefact `dorelli-secrets`
  van de run. In een openbare repository zet de Action geen artefact en geen
  token in de samenvatting, want die zijn daar voor iedereen te zien: maak
  het registry-wachtwoord dan in je portaal, tabblad Agents. Had de eerste
  run daar geen `id-token: write`, dan is de site niet gebonden en is een
  deploy-token nodig: maak het ook in je portaal, en bind de site met één run
  zoals hierboven, met het token en `bind-github: true`.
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
| `site-id` | een bestaande site bijwerken; geen secret |
| `deploy-token` | alleen nodig zonder `permissions: id-token: write`; zet het in de repository secrets |
| `bind-github` | `true` bindt een bestaande site met deploy-token aan deze repository (één run volstaat); standaard `false` |
| `registry-user`, `registry-password` | app: de registry-toegang uit de eerste publicatie, als secrets |
| `port` | app: de poort waarop je app luistert (standaard 3000) |

## Uitvoer

`url` (het adres van de site), `site-id` en `plan`.

De bron van deze Action is `.github/actions/dorelli-deploy/` in het platform
van Dorelli Cloud; deze repository is de spiegel die `uses:` ophaalt.

## Secrets voor een App

Geef de stap een blok `secrets`, één `NAAM=waarde` per regel, met de waarde uit
je repository secrets (`API_KEY=${{ secrets.API_KEY }}`). De Action maskeert elke
waarde in de log en stuurt ze mee met de PUT; het platform zet ze alleen op de
secrets van de container (`lib/app-secrets.ts`). Vanaf de tweede publicatie;
`PORT`, `DATABASE_URL`, `POSTGRES_URL`, `REDIS_URL`,
`STORAGE_CONNECTION_STRING` (ook met een achtervoegsel) en `DORELLI_*` zijn van
het platform. Hooguit 20 per app; alleen op een Azure-plek. Gebruik alleen
waarden uit `secrets.*`: een waarde uit `vars` of een output staat al in de
log voordat de Action hem maskeert. Een waarde van meerdere regels kan niet.
