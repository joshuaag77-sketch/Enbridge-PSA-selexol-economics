# PSA → Selexol Upgrade Economics

Executive-friendly, static web app to screen the economics of upgrading an RNG plant from PSA to Selexol. All calculations run in-browser and the app can be deployed on GitHub Pages.

## What this tool does
- Computes incremental annual value, payback, NPV, and IRR for a PSA → Selexol upgrade.
- Compares PSA vs Selexol net annual value with charts and a transparent calculation trace.
- Supports scenario comparison with CSV export and shareable links.
- Includes a sensitivity view with one-way sliders and a tornado chart.

## Calculation overview (high level)
- Annual methane feed is computed from flow, methane fraction, uptime, and hours/year.
- Sellable methane is based on recovery and converted to MMBtu using HHV.
- Effective value is either computed from gas + RINs + realization (+ production credit) or directly input.
- Fuel gas penalty is valued at gas price only.
- Net annual value = revenue - fuel cost.
- Incremental benefit = Selexol net - PSA net.
- Adjusted CAPEX applies 45Z ITC and grants.
- Payback, NPV, and IRR are calculated from the incremental cashflows.

## Run locally
- Open `index.html` directly in a browser, or
- Use a simple local server:

```bash
# Python
python -m http.server 8080

# Node (if you have it)
npx serve .
```

Then visit `http://localhost:8080`.

## Deploy to GitHub Pages
1. Create a GitHub repository and add these files.
2. Push the repo to GitHub.
3. Go to Settings → Pages.
4. Under “Build and deployment”, select “Deploy from a branch”.
5. Choose your default branch (e.g., `main`) and set the folder to `/root`.
6. Save. GitHub will provide a public URL.

## Notes on assumptions
- Fuel gas penalty is valued at gas price only (no RIN stack applied).
- Effective value uses: gas price + (RIN price × RIN yield × realization) + production credit.
- If direct effective value is used, it is combined with production credit as well.

## CDN usage
- Chart.js is loaded via CDN to render charts. No other external dependencies are required.
