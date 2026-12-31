# ROSAEL FX INTELLIGENCE — v0.4.0

This is a static progressive web app (PWA) foundation designed for GitHub Pages.

## Included in this build
- 30-instrument navigation and individual research workspace placeholders.
- Seven planned specialist-agent role descriptions (not running AI agents).
- Macro dashboard with a manual Update data button.
- Public World Bank API requests for annual GDP growth, inflation and unemployment observations for the US, Euro Area, Australia, Canada, Japan, New Zealand and Switzerland.
- Explicit labels for data limitations and unavailable integrations.

## Important limitations
- World Bank observations are annual and may be delayed. They are not the latest two-month economic releases or real-time trading signals.
- This build does not include live FX prices, MT5 connectivity, AI model calls, COT/Reuters/Bloomberg feeds, automated hourly monitoring, push notifications, email reports or validated POI generation.
- If World Bank requests fail, check the internet connection and retry. A browser or network restriction may prevent the API request.

## Deploy
Upload all seven files from this folder to the root of the `main` branch of the GitHub repository, replacing files with the same names. Do not upload only the ZIP file. Then commit the changes and allow GitHub Pages to redeploy.

Version: 0.4.0
