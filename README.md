# Uniting the People

Explore legislation, compare arguments and record a civic vote. These votes express community opinion and have no effect on an official election.

[Explore bills](https://unitingthepeople.org/bills) · [How voting works](https://unitingthepeople.org/how-it-works) · [Verify a receipt](https://unitingthepeople.org/verify)

## Run locally

Use Node.js 22 and npm. From a clone of this repository, run

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. Use a development Supabase project for accounts and database features. Read the example file before configuring integrations. Keep private keys out of browser variables and version control.

The Next.js app lives in `src/app`. Database migrations live in `supabase/migrations`, Solidity contracts in `contracts` and congressional data tools in `congress_connector`.

## Participate

[Start a club](docs/community/START-A-CLUB.md) · [Try a classroom project](docs/community/CLASSROOM-PROJECTS.md) · [Host an event](docs/community/EVENT-IN-A-BOX.md)

Read the [contribution guide](CONTRIBUTING.md) and [code of conduct](CODE_OF_CONDUCT.md). Released under the [MIT License](LICENSE).
