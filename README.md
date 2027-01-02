# City atlas

A free map of a city in 3D, for everybody who walks, bikes or skates there: streets, buses, places, stories, what happens this week, and your way there.
It is a plain website, without an account. Online: https://map.opensourceoutside.org

## The cities

The front page (`index.html`, `front.css`) asks which city you want to see: `/groningen/`, `/longbeach/`, `/santabarbara/`, `/pasadena/` or `/downtownla/`.
These folders are made by a program, so do not change files in them by hand. In each city, "Where this comes from" names every source, and says what is missing and why.
Heights and roofs are measured; windows, doors, wall colours and leaves are drawn or estimated, and the page says so.

To try it: `python -m http.server 8000 --bind 127.0.0.1` in this folder, then open http://localhost:8000. The weather and roadworks are only there after `python .github/atlas.py` and `python .github/live.py`.

## What stays private

- The browser may only talk to the address the site itself is on; the page blocks everything else, apart from the exception below. There is no map company, no search service and no statistics.
- The exception, only while you switch them on: shared bikes in California and live buses in Long Beach. Your browser then asks BCycle, Long Beach Bike Share or
  Long Beach Transit itself, so they see your internet address. Nothing about you or your trip is in that question.
- Rides, answers, spots, photos, gear and settings are saved in your browser. If you clear the browser's data they are gone. When the browser does not allow saving, the map says so.
- Nothing is shared by itself. On the page to share you choose what goes along, also each photo and how much is told about it. The atlas then makes a text and files, and
  you send them yourself, with your own email program, to email@opensourceoutside.org. Whoever reads that sees your email address, as with every email. A person looks at it before anything is used or made public.
- Whoever hosts the site can see that somebody visits it, as with every website.

## Weather, roadworks and timetables

`.github/workflows/site.yml` puts the site online and fetches the weather, the sea (`.github/atlas.py`) and the roadworks of Groningen (`.github/live.py`). It is planned every quarter of an hour, but GitHub
often skips it for hours. When the weather is older than an hour, the atlas shows the hour of now out of the forecast and says so. `.github/workflows/timetables.yml` renews the timetables twice a week.

## Files

- `js/`: parts that every city has a copy of, such as recording (`recorder.js`), saving on this device (`store.js`) and routes (`routes.js`)
- `sw.js`: the first skate app was here until January 2027. This takes its copy off phones, and has to stay
- `skate.html`, `old.html`, `city/`, `long-beach/`, `santa-barbara/`: old addresses, which lead to the right page
