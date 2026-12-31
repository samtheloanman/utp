# Contributing to Uniting the People

Choose an issue labeled `good-first-issue`, `school-project`, `marketing` or `local-event`. Comment with your plan before starting. For a new issue, describe what you expected, what happened and how to reproduce it. Remove personal details from screenshots.

For civic content, link the original measure, jurisdiction, version and date. Separate the text of a proposal from predictions about its effects. Include credible arguments on both sides.

1. Fork the repository, branch from current master and follow the [setup guide](README.md).
2. Keep each change focused. Add a failing regression test before fixing a bug. For contracts run `npm run compile` to refresh generated interfaces.
3. Run `npm run ci:fast`. Check keyboard navigation and a narrow screen for interface changes.
4. Open a pull request against master with the issue link, rationale, test results and any setup or migration steps.

Follow the [code of conduct](CODE_OF_CONDUCT.md). Report security concerns privately to maintainers through GitHub private vulnerability reporting when available. Never publish credentials or private user data in an issue.
