# Repository guide

Instructions for coding agents and contributors.

## Commands

```
npm run lint       # npm run format fixes most of what it finds
npm run build      # also checks types
npm test
npm run e2e -- --project=android   # build first. CI also runs iphone
```

## Rules

- Never commit a real walk, in tests, screenshots or anywhere else. Test walks are made up.
- No route or position leaves the phone. Do not add a server, analytics, or a request to another site. The security policy in `index.html` must keep blocking them.
- "Copy results" must never contain a place or a position.
- A walk keeps recording when the map or the network fails.
- Do not add a dependency when the browser already covers the need.
- A merge to `main` is published once the checks pass.

## Structure

- `src/walk.ts` decides which positions count and which hexagons they open. `src/results.ts` works out the results. Both are plain functions, tested in `test/`.
- `src/events.ts` stores a walk as a list of events. Fog and results are always worked out from that list.
- `src/main.ts` runs the page. It loads `src/map.ts` later, so the start screen does not wait for the map. Import only types from `map.ts`.
- `scripts/build_city.py` makes the map file of a city from open data.
