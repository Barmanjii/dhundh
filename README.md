# Dhundh

A city exploration game. Your city starts hidden under fog and clears as you walk it.

The current version is a walk test. It measures whether a web page tracks a walk well enough on a phone: how accurate the positions are, how many are lost, and how much battery it uses.

Try it: https://barmanjii.github.io/dhundh/

## Run it

Needs Node 22 or newer.

```
npm install
npm run dev
```

Phones only share their location with pages on `https` or `localhost`, so testing on a phone needs an `https` address.

| Command         | What it does                                                             |
| --------------- | ------------------------------------------------------------------------ |
| `npm run build` | Checks types and builds the page into `dist/`                            |
| `npm run lint`  | Checks style and common mistakes                                         |
| `npm test`      | Tests the rules for clearing fog and the results                         |
| `npm run e2e`   | Plays a made-up walk in a phone-sized browser. Run `npm run build` first |

Every push is checked. A merge to `main` is published once the checks pass.

## How it works

- The map is one file for the whole city, downloaded once. `scripts/build_city.py` makes it from open data.
- The city is divided into hexagons about 50 m across. A good position opens the hexagon it is in.
- A walk is stored on the phone as a list of events. The fog and the results are worked out from that list.

## Privacy

There is no server that receives anything. The page's security policy makes the browser block requests to other sites. "Copy results" leaves out places and positions; "Save full log" contains the exact route.

Never commit a real walk. Test walks are made up.

## Map data

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the Open Database License, from [Overture Maps Foundation](https://overturemaps.org).
