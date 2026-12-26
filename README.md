# skatemap

A skate guide to your city: spots, food, places to hang out, and a way there that suits *you*, on a board, on foot or
by bike. It knows the surface, traffic, sidewalks, bike lanes, slopes and light of the streets, and it learns how rough
they are from your own rides. It is a plain website, made to work without an account and without internet.

## Try it

In this folder:

```
python -m http.server 8000 --bind 127.0.0.1
```

Then open http://localhost:8000 for the cities. The first skate app is still at http://localhost:8000/skate.html, but no page links to it any more. A phone only gives a website its GPS and motion sensor over https,
so recording on a phone works once the site is on GitHub Pages (or another https address).

The first app is still there as `old.html`, until the new one has done a real ride. Both use the same saved data.

## The city atlas

The front page (`index.html`, `front.css`, `front.js`) asks which city you want to see: `/groningen/`, `/longbeach/` or `/santabarbara/`, each a 3D map of the whole city.
All three are made by a program, so do not change files in those folders by hand. The atlas has its own garage: what you had in the
first skate app is copied once. Your rides are the same in both, in the same browser. Heights and roofs are measured; windows, doors, wall colours and leaves are drawn or estimated, and
the page says so. The weather comes with the site. GitHub is asked for it four times an hour, but in practice
it came every four to eight hours (23 to 26 December 2026). When it is older than an hour, the atlas shows the hour of now out of the forecast and says so. Data: 3DBAG (tudelft3d and 3DGI, CC BY 4.0), BAG and BGT (Kadaster), AHN,
Gemeente Groningen (CC BY 4.0), Beeldmateriaal Nederland (CC BY 4.0), U.S. Geological Survey, USDA NAIP, City of Long Beach, OVapi, NDW, Santa Barbara MTD, Long Beach Transit, OpenStreetMap contributors (ODbL), Open-Meteo.com (CC BY 4.0), NOAA (tides and a wave buoy).

## What stays private

- The browser may only talk to the address the site itself is on; the page blocks everything else, apart from the exceptions below. There is no map company, no search service and no statistics.
- In the city atlas, only while you switch them on: shared bikes in California and live buses in Long Beach. Your browser then asks BCycle, Long Beach Bike Share or
  Long Beach Transit itself, so they see your internet address. Nothing about you or your trip is in that question.
- One exception, only in `old.html`: "Satellite photo", off until you switch it on. Those pictures come from PDOK, the
  map service of the Dutch government, which can then see which part of the city you look at.
- The city is downloaded once (Groningen: 39 MB, and then the street photos). The map starts after the first 16 MB. After that, searching, planning
  and looking at the map happen on your device. All street photos come as one file, so nobody can see which
  street you look at.
- Rides, answers, spots, photos, gear and settings are saved in your browser. If you clear the browser's data they are
  gone, so use "Save a copy" under You, Data. That file shows where you have been. "Open a copy" puts it in another
  browser, beside what is already there; the newest answer wins.
- Nothing is shared by itself. On the page to share in the atlas you choose what goes along, also each photo and how much is told about it. The atlas then makes a text and files, and
  you send them yourself, with your own email program, to email@opensourceoutside.org. Whoever reads that sees your email address, as with every email. A person looks at it before anything is used or made public.
- Whoever hosts the site can see that somebody downloads it, as with every website.

## Recording a ride

A web page stops hearing the GPS and the motion sensor when the screen goes off. So the app keeps the screen on, and
"In my pocket" makes it black and deaf to your leg; hold to open it. That also happens by itself after half a minute
when you said the phone is in a pocket or a bag. If the screen does go off, the phone plays a falling tune, and the
missing part becomes a dotted line instead of a guess. The app also asks which pocket, and which foot is in front:
a phone on your push leg shakes with every push.

Beside the route it keeps everything the motion sensor said (about 3 MB an hour), for learning to tell a push from a
brick. That stays on your phone and in "Save a copy"; it is not in what you share with the maker.

## Notes for the maker

After a ride, and under You, Data, you can write what should be better. "Share" makes one file with your notes and,
if you choose that, your rides, and opens the share menu of your phone. The app itself still sends nothing.
Shared rides leave out everything within 200 m of where any of your rides started or ended, and names and clock
times. The kind of phone goes along. To read such a file: You, Data, "Open a copy". It is only shown,
not added to your own data.

## How a route is chosen

Every street gets a factor from your wishes: 2 means "I would go twice as far to avoid this". The
route with the lowest total of length times factor wins, within the detour you allow. "Never" closes
a street, except close to your start and end. The numbers behind this are in `js/routes.js`.

Roughness goes from 0 (very smooth) to 10. For each street the best available answer is used:
measured by you, reported by an OpenStreetMap mapper, predicted from streets with the same paving, or
unknown. The app always says which one it is.

What it does not know yet: slopes outside the part of the city where heights were measured, how busy a road really is (that comes from
the kind of road and its speed limit), and roadworks.

## What the app and the workshop give each other

**From the app: a shared file** (`skatemap-notes.txt` or `skatemap-reports.txt`, JSON inside): `format: "skatemap-shared"`, `version: 1`, and
`ideas`, `rides` and `reports`, each of which can be missing. A report has `id`, `date`, `at` (longitude, latitude), `place` and `street` in words,
`accuracy` in metres, `late` (seconds since the last GPS position), and what was filled in, or null: `what` (loose, hole, glass, blocked,
crossing, great, map, other), `bad` (1 to 3), `ground` (a word from `harvester/words.py`), `colour` (red, yellow, brown, grey, dark),
`laid` (herringbone, rows, mixed), `note`, and `photos` as data addresses. What is wrong with a street (`what`) is kept apart from what it is made of (`ground`).

**To the app: the city pack.** In `strips.pmtiles` a strip can have, beside `paving`: `colour` (its real colour, "#rrggbb"), `laid`
(herringbone or rows) and `by` (map, person or model). Where they are missing the app draws the usual colour and pattern.
`outside.pmtiles` has points with `k` (tree, light, bin, drain), and for trees `h` (metres) and `f` (0 round, 1 needles, 2 narrow).

## Rain, wind and roadworks

`.github/workflows/site.yml` puts the site online and fetches these (`.github/live.py`), so that a phone only talks to
this site. It is planned every quarter of an hour, but GitHub often skips it for hours. It needs Settings, Pages, Source: GitHub Actions. Without it the app works the same, but says nothing about the weather.

## City data

Each city is a folder in `packs/`, made by the harvester (`../harvester`). See its README.

## Files

The app (`skate.html`, `guide.css`) is in `js/guide/`:

- `main.js`: the screens. Search, panel, map buttons and bar never move
- `city.js`: loading the city, the map and its layers, and what your rides say. The only file that names a city
- `spots.js`, `hang.js`, `facts.js`, `town.js`, `finder.js`: spots and places, what is known about them, and hills
- `way.js`, `side.js`, `streets.js`, `paving.js`: your way, seen from the side, and the streets and paving on the map
- `drawer.js`: on a phone, the panel that goes up and down, and room for the keyboard
- `reports.js`: what you notice on the street, and sharing it
- `live.js`: rain, wind, roadworks and events
- `outside.js`: trees, street lights, bins and drains
- `roll.js`: the screen while you ride
- `you.js`, `boards.js`, `data.js`, `sheet.js`: your garage and profiles, your data, and a sheet over the screen

Shared by both apps, or only for the first one (`old.html`, `style.css`):

- `js/app.js`: the screens of the first app. A map with a street along the bottom (the dock); everything else is a sheet over it.
- `js/strip.js`: the street seen from the side, which becomes your route unrolled
- `js/drawings.js`: boards, bikes and shoes, drawn from their real sizes, and the colours of the app
- `js/garage.js`, `js/wishes.js`, `js/card.js`: the garage, how you like to ride, and the street card
- `js/map.js`: drawing and colouring the map
- `js/routes.js`, `js/preferences.js`: routes and what you like
- `js/roughness.js`, `js/gear.js`: how rough streets are and how your wheels feel it
- `js/network.js`, `js/pack.js`, `js/search.js`: the streets, the city download, finding addresses
- `js/ideas.js`: notes for the maker, and sharing them
- `js/recorder.js`, `js/ride.js`, `js/store.js`: recording rides, the holes in them, and saving on this device
- `js/pocket.js`, `js/carry.js`, `js/sound.js`: the phone in your pocket
- `js/look.js`: pictures of a street: yours, from Panoramax, from above, or drawn
- `sw.js`: starting without internet
- `vendor/`: MapLibre, PMTiles and the fonts, with their licences
- `before-garage/`: the app as it was before the redesign of 22 December 2026, to look back at. It can go.
- `areas/`, `data/`, `tools/`: from the first version, no longer used. They and `before-garage/` stay on the maker's
  computer; `.gitignore` lists what goes online.
