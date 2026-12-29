# Wild Wilderness Weekend meal service

The Worker serves the signup UI and POST /api/meals. Configure TRIP_PIN as a secret on the host before deploying. The site requires the DB binding and applies migrations from drizzle. Do not commit secrets. The PIN is shared, so guests can act as each other.

Run node --test test.mjs with Node 24, then bash scripts/build.sh and node scripts/validate-artifact.mjs. GitHub Pages uses the root frontend. Standalone hosted builds use a copy of those two frontend files under public/. Keep the copies synchronized on deployment.
