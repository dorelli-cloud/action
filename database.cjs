// Of een App een database vraagt (besluit 0036). De Action roept dit aan
// voor de eerste publicatie met de input `database`:
//
//   node database.cjs <auto|true|false> <map van de app> [<map van de repository>]
//
// Op stdout komt `true` of `false`, op stderr de reden in het Engels (de
// Action zet die in het log). Met `auto` is het antwoord alleen `false` als
// niets in de app of de repository op een database wijst. Bij twijfel, een
// map die niet te lezen is of een kapotte package.json, is het `true`: een
// App die een database gebruikt en er geen krijgt, start niet, en een
// database te veel kost niets wat de klant merkt. Zonder deze stap (een
// oudere versie van de Action) stuurt de Action geen veld, en ook dan krijgt
// de App een database.
//
// Bewust zonder afhankelijkheden: dit draait op elke GitHub-runner.
"use strict";
const fs = require("fs");
const path = require("path");

/** Pakketten die een database aanspreken; een van deze in een package.json is genoeg. */
const PAKKETTEN = [
  "pg", "pg-promise", "postgres", "pg-pool", "@neondatabase/serverless", "@vercel/postgres",
  "@prisma/client", "prisma", "drizzle-orm", "knex", "typeorm", "sequelize", "kysely", "slonik",
  "@mikro-orm/core", "@mikro-orm/postgresql", "objection", "bookshelf", "massive",
  "mysql", "mysql2", "better-sqlite3", "sqlite3", "@libsql/client",
  "@databases/pg", "pg-native", "postgraphile", "@sequelize/core", "@sequelize/postgres", "@effect/sql-pg",
  "@payloadcms/db-postgres", "@adonisjs/lucid", "mariadb", "dbmate",
];
/** Lockfiles: daar staat een pakket ook als alleen een eigen pakket het noemt. */
const LOCKS = new Set(["package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "yarn.lock", "bun.lock"]);
/** Bestanden die alleen bestaan als er een database is. */
const BESTANDEN = [/^schema\.prisma$/, /^drizzle\.config\.[cm]?[jt]s$/, /^knexfile\.[cm]?[jt]s$/, /^ormconfig\.(json|[cm]?[jt]s)$/];
/**
 * Tekst die de variabele kan lezen die wij zetten, of een verbinding noemt:
 * broncode in elke taal die een eigen Dockerfile kan draaien, scripts,
 * configuratie en de Dockerfile zelf (aanvalsronde F5).
 */
const TEKST = /\.((m|c)?(j|t)sx?|astro|vue|svelte|py|go|rb|php|java|kt|rs|ex|exs|cs|sh|bash|json|ya?ml|toml|ini|conf|sql|prisma)$/i;
const TEKSTNAAM = /^(Dockerfile(\..+)?|Containerfile|Procfile|Makefile|\.env(\..+)?)$/;
const VERBINDING = /DATABASE_URL|postgres(ql)?:\/\//;
const OVERSLAAN = new Set(["node_modules", ".git", ".next", "dist", "build", "out", ".turbo", ".cache", "coverage", ".svelte-kit", ".nuxt", ".output"]);
const MAX_BESTANDEN = 20000;
const MAX_BRON_BYTES = 512 * 1024;

function pakketNoemtDatabase(bestand) {
  const p = JSON.parse(fs.readFileSync(bestand, "utf8"));
  const velden = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];
  for (const v of velden) {
    const d = p && typeof p[v] === "object" && p[v] ? p[v] : {};
    const hit = PAKKETTEN.find((n) => Object.prototype.hasOwnProperty.call(d, n));
    if (hit) return hit;
  }
  return null;
}

/**
 * Loopt door een map en geeft de eerste reden voor een database, of null.
 * Gooit bij een fout die het antwoord onzeker maakt; de aanroeper maakt daar
 * `true` van.
 */
function zoek(map) {
  const rij = [map];
  let geteld = 0;
  while (rij.length) {
    const nu = rij.shift();
    let items;
    try {
      items = fs.readdirSync(nu, { withFileTypes: true });
    } catch (e) {
      if (nu === map) throw e;
      continue;
    }
    for (const it of items) {
      if (++geteld > MAX_BESTANDEN) throw new Error(`more than ${MAX_BESTANDEN} files`);
      const vol = path.join(nu, it.name);
      if (it.isDirectory()) {
        if (!OVERSLAAN.has(it.name)) rij.push(vol);
        continue;
      }
      // Een link naar een map of bestand elders: wat daar staat, zien we niet.
      if (it.isSymbolicLink()) throw new Error(`${path.relative(map, vol)} is a link`);
      if (!it.isFile()) continue;
      // Een submodule die de checkout niet ophaalt, kan een database noemen.
      if (it.name === ".gitmodules") throw new Error(`${path.relative(map, vol)} names submodules`);
      const naam = path.relative(map, vol) || it.name;
      if (it.name === "package.json") {
        const hit = pakketNoemtDatabase(vol);
        if (hit) return `${naam} uses ${hit}`;
      }
      if (BESTANDEN.some((r) => r.test(it.name))) return `${naam} exists`;
      if (LOCKS.has(it.name)) {
        const tekst = fs.readFileSync(vol, "utf8");
        // package-lock: "node_modules/pg"; pnpm, yarn en bun: pg@8 aan het begin, na een spatie, quote of slash.
        const hit = PAKKETTEN.find((n) => {
          const e = n.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
          return new RegExp(String.raw`(^|[\s"'/])${e}@|node_modules/${e}"`, "m").test(tekst);
        });
        if (hit) return `${naam} locks ${hit}`;
        continue;
      }
      if (TEKST.test(it.name) || TEKSTNAAM.test(it.name)) {
        // Te groot om te lezen is twijfel, en twijfel is een database.
        if (fs.statSync(vol).size > MAX_BRON_BYTES) throw new Error(`${naam} is larger than ${MAX_BRON_BYTES / 1024} KB`);
        if (VERBINDING.test(fs.readFileSync(vol, "utf8"))) return `${naam} reads DATABASE_URL or names a Postgres connection`;
      }
    }
  }
  return null;
}

/** Het antwoord voor de Action: { database, reden }. */
function beslis(stand, map, repo) {
  const s = String(stand ?? "").trim().toLowerCase();
  if (s === "true") return { database: true, reden: "input database: true" };
  if (s === "false") return { database: false, reden: "input database: false" };
  if (s !== "auto" && s !== "") throw new Error(`input database: use auto, true or false, not '${stand}'`);
  const mappen = [map];
  // Een monorepo: de app zelf noemt soms alleen een eigen pakket, en dat noemt
  // de database. Daarom ook de hele repository.
  if (repo && path.resolve(repo) !== path.resolve(map)) mappen.push(repo);
  for (const m of mappen) {
    try {
      const r = zoek(m);
      if (r) return { database: true, reden: r };
    } catch (e) {
      return { database: true, reden: `could not check ${m} (${e.message}), so the app gets a database` };
    }
  }
  return { database: false, reden: "no database library, Prisma, Drizzle or Knex file, or DATABASE_URL found" };
}

module.exports = { beslis, PAKKETTEN };

if (require.main === module) {
  try {
    const r = beslis(process.argv[2], process.argv[3] || ".", process.argv[4] || "");
    process.stderr.write(`Database: ${r.database ? "yes" : "no"} (${r.reden})\n`);
    process.stdout.write(r.database ? "true" : "false");
  } catch (e) {
    process.stderr.write(`${e.message}\n`);
    process.exit(2);
  }
}
