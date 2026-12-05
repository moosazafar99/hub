# Flight watch: Edmonton → Beirut, July 2027

Keeps searching Google Flights for the cheapest **YEG → BEY round trip** that
gets you to Lebanon for **all of July 2 and July 3, 2027**, and tells you when
the price drops.

Each sweep searches every combination of:

| | default (edit `config.json`) |
|---|---|
| Leave Edmonton | Jun 26 – Jul 1, 2027 |
| Must land in Beirut by | Jul 1, 23:59 Beirut time (checked on the final leg, so long layovers can't sneak past) |
| Fly home | Jul 4 – Jul 9, 2027 |
| Cabin / passengers / currency | economy, 1 adult, CAD |
| Self-transfer / separate tickets | hidden |

That is 36 searches per sweep, a few seconds apart. Itineraries that land too
late are dropped, the rest are ranked by price.

## Option A: let GitHub run it for you (no computer needed)

`.github/workflows/flight-watch.yml` runs a sweep every 6 hours.

1. Merge this branch into `main` (GitHub only runs schedules from the default branch).
2. Actions tab → **Flight watch** → **Run workflow** to do the first sweep now.
3. Each run's results table is on the run's summary page.
4. When a **new lowest price** appears it opens an issue in this repo, which
   GitHub emails to you.
5. Optional phone push: install the free **ntfy** app, subscribe to a long,
   unguessable topic name, then add it as a repo secret named `NTFY_TOPIC`
   (Settings → Secrets and variables → Actions).

If a run fails with "Every search failed", Google is refusing GitHub's
servers for that run; use Option B.

## Option B: run it on your own computer

```bash
cd tools/flight-watch
pip install -r requirements.txt
python3 flight_watch.py          # sweeps now, then every 6 hours until Ctrl+C
python3 flight_watch.py --once   # a single sweep
```

Results go to `data/`: `latest.md` (last sweep's table with booking links),
`history.csv` (every sweep's 10 cheapest), `best.json` (lowest ever).

Alerts on a new low, via environment variables:

```bash
export NTFY_TOPIC=your-secret-topic        # phone push
# or email (Gmail needs an App Password):
export SMTP_HOST=smtp.gmail.com SMTP_PORT=587 SMTP_USER=you@gmail.com SMTP_PASS=app-password ALERT_EMAIL_TO=you@gmail.com
```

Set `"alert_below_price": 1500` in `config.json` to also be pinged on every
sweep where the cheapest fare is at or below that.

## Notes

- Prices are what Google Flights shows for the round trip; the link opens that
  exact search so you can pick the return flight and book.
- It uses the unofficial `fast-flights` scraper. If Google changes its page,
  searches start failing; `pip install -U fast-flights` usually fixes it.
