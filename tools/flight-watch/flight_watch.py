#!/usr/bin/env python3
"""Keep searching Google Flights for the cheapest Edmonton -> Beirut round trip.

Goal: be in Lebanon for all of July 2 and July 3, 2027. So every search is a
round trip that
  * leaves Edmonton on a day between depart_from and depart_to,
  * actually lands in Beirut no later than latest_arrival (Beirut local time;
    the arrival of the final leg is checked, so overnight connections count),
  * flies home on a day between return_from and return_to.

Every date combination is searched, the cheapest qualifying fare is recorded,
and you are alerted whenever a new lowest price shows up.

Usage:
    python3 flight_watch.py              # search now, then again every N hours, forever
    python3 flight_watch.py --once       # one sweep and exit (what GitHub Actions runs)
    python3 flight_watch.py --config other.json

Alerts (all optional, set as environment variables):
    NTFY_TOPIC   push notification to your phone via the free ntfy app
                 (install ntfy, subscribe to a hard-to-guess topic name, set it here)
    SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, ALERT_EMAIL_TO
                 send an email (for Gmail: smtp.gmail.com, 587, an App Password)

Files written next to this script, in data/:
    history.csv   every qualifying fare found on every sweep
    best.json     the lowest fare ever seen
    latest.md     a readable table of the last sweep
"""
import argparse
import csv
import json
import os
import smtplib
import sys
import time
import urllib.request
from datetime import date, datetime, timedelta
from email.message import EmailMessage
from pathlib import Path

try:
    from fast_flights import FlightQuery, FlightsNotFound, Passengers, create_query, get_flights
except ImportError:
    sys.exit("Missing dependency. Run:  pip install -r requirements.txt")

HERE = Path(__file__).resolve().parent
DATA = HERE / "data"


def log(msg):
    print(f"[{datetime.now():%Y-%m-%d %H:%M:%S}] {msg}", flush=True)


def daterange(start, end):
    d = date.fromisoformat(start)
    stop = date.fromisoformat(end)
    while d <= stop:
        yield d
        d += timedelta(days=1)


def to_dt(simple):
    """fast_flights SimpleDatetime -> datetime (local time at that airport)."""
    y, m, d = simple.date
    hh, mm = simple.time
    return datetime(y, m, d, hh, mm)


def search_one(cfg, dep, ret):
    """Return the qualifying round-trip options for one (depart, return) pair."""
    q = create_query(
        flights=[
            FlightQuery(date=dep.isoformat(), from_airport=cfg["origin"], to_airport=cfg["destination"]),
            FlightQuery(date=ret.isoformat(), from_airport=cfg["destination"], to_airport=cfg["origin"]),
        ],
        trip="round-trip",
        seat=cfg.get("seat", "economy"),
        passengers=Passengers(adults=cfg.get("adults", 1)),
        currency=cfg.get("currency", "CAD"),
        language="en-US",
        max_stops=cfg.get("max_stops"),
        hide_separate_and_self_transfer=cfg.get("hide_self_transfer", True),
    )
    try:
        results = get_flights(q)
    except FlightsNotFound:
        return [], q.url()

    latest_arrival = datetime.fromisoformat(cfg["latest_arrival"])
    options = []
    for f in results:
        if not f.flights or not f.price:
            continue
        depart_at = to_dt(f.flights[0].departure)
        arrive_at = to_dt(f.flights[-1].arrival)
        if arrive_at > latest_arrival:
            continue  # lands too late to be in Lebanon for the required days
        options.append({
            "depart_date": dep.isoformat(),
            "return_date": ret.isoformat(),
            "price": int(f.price),
            "airlines": ", ".join(f.airlines),
            "stops": len(f.flights) - 1,
            "route": " > ".join([f.flights[0].from_airport.code] + [s.to_airport.code for s in f.flights]),
            "leaves": depart_at.strftime("%a %b %d %H:%M"),
            "lands_beirut": arrive_at.strftime("%a %b %d %H:%M"),
            "url": q.url(),
        })
    return options, q.url()


def sweep(cfg):
    """Search every date combination. Returns all qualifying options, cheapest first."""
    pause = cfg.get("pause_between_searches_seconds", 4)
    pairs = [(d, r) for d in daterange(cfg["depart_from"], cfg["depart_to"])
             for r in daterange(cfg["return_from"], cfg["return_to"])]
    found, failures = [], 0
    for i, (dep, ret) in enumerate(pairs, 1):
        for attempt in range(3):
            try:
                options, _ = search_one(cfg, dep, ret)
                break
            except Exception as e:  # network hiccup, Google throttling, parse change
                log(f"  {dep} -> {ret}: attempt {attempt + 1} failed: {e!r}")
                time.sleep(pause * (attempt + 2) * 2)
        else:
            failures += 1
            continue
        cheapest = min((o["price"] for o in options), default=None)
        log(f"  [{i}/{len(pairs)}] out {dep} / back {ret}: "
            f"{len(options)} qualifying, cheapest {cheapest if cheapest is not None else '-'} {cfg['currency']}")
        found.extend(options)
        time.sleep(pause)
    found.sort(key=lambda o: o["price"])
    return found, failures, len(pairs)


def save(cfg, found, checked_at):
    DATA.mkdir(exist_ok=True)
    hist = DATA / "history.csv"
    fields = ["checked_at", "price", "currency", "depart_date", "return_date", "airlines",
              "stops", "route", "leaves", "lands_beirut", "url"]
    new_file = not hist.exists()
    with hist.open("a", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=fields)
        if new_file:
            w.writeheader()
        # Keep the file small: only the 10 cheapest of each sweep.
        for o in found[:10]:
            w.writerow({"checked_at": checked_at, "currency": cfg["currency"], **o})

    lines = [f"# {cfg['origin']} -> {cfg['destination']} round trips, checked {checked_at}", "",
             f"Land in Beirut by {cfg['latest_arrival']}, fly home {cfg['return_from']} to {cfg['return_to']}.", "",
             f"| Price ({cfg['currency']}) | Out | Back | Lands Beirut | Airlines | Stops | Route | Link |",
             "|---:|---|---|---|---|---:|---|---|"]
    for o in found[:15]:
        lines.append(f"| {o['price']:,} | {o['depart_date']} | {o['return_date']} | {o['lands_beirut']} | "
                     f"{o['airlines']} | {o['stops']} | {o['route']} | [Google Flights]({o['url']}) |")
    if not found:
        lines.append("| - | no qualifying flights found this sweep | | | | | | |")
    (DATA / "latest.md").write_text("\n".join(lines) + "\n")
    return "\n".join(lines)


def load_best():
    p = DATA / "best.json"
    return json.loads(p.read_text()) if p.exists() else None


def describe(o, cur):
    return (f"{o['price']:,} {cur} round trip - out {o['depart_date']} (leaves {o['leaves']}, "
            f"lands Beirut {o['lands_beirut']}), back {o['return_date']}. "
            f"{o['airlines']}, {o['stops']} stop(s): {o['route']}\n{o['url']}")


def notify(title, body):
    topic = os.environ.get("NTFY_TOPIC")
    if topic:
        try:
            req = urllib.request.Request(f"https://ntfy.sh/{topic}", data=body.encode(),
                                         headers={"Title": title, "Priority": "high", "Tags": "airplane"})
            urllib.request.urlopen(req, timeout=20)
            log("  push notification sent")
        except Exception as e:
            log(f"  push notification failed: {e!r}")

    host, to = os.environ.get("SMTP_HOST"), os.environ.get("ALERT_EMAIL_TO")
    if host and to:
        try:
            msg = EmailMessage()
            msg["Subject"], msg["To"] = title, to
            msg["From"] = os.environ.get("SMTP_USER", to)
            msg.set_content(body)
            with smtplib.SMTP(host, int(os.environ.get("SMTP_PORT", 587)), timeout=30) as s:
                s.starttls()
                if os.environ.get("SMTP_USER"):
                    s.login(os.environ["SMTP_USER"], os.environ.get("SMTP_PASS", ""))
                s.send_message(msg)
            log("  email sent")
        except Exception as e:
            log(f"  email failed: {e!r}")


def run_once(cfg):
    checked_at = datetime.now().strftime("%Y-%m-%d %H:%M")
    log(f"Sweep: {cfg['origin']} -> {cfg['destination']}, out {cfg['depart_from']}..{cfg['depart_to']}, "
        f"back {cfg['return_from']}..{cfg['return_to']}, land by {cfg['latest_arrival']}")
    found, failures, total = sweep(cfg)
    table = save(cfg, found, checked_at)
    print("\n" + table + "\n", flush=True)

    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a") as fh:
            fh.write(table + "\n")

    if failures == total:
        log("Every search failed - Google may be blocking this network. Nothing recorded.")
        return 2
    if not found:
        log("No qualifying flights this sweep.")
        return 0

    cur = cfg["currency"]
    cheapest = found[0]
    best = load_best()
    new_low = best is None or cheapest["price"] < best["price"]
    threshold = cfg.get("alert_below_price")
    if new_low:
        prev = f" (was {best['price']:,} {cur})" if best else ""
        log(f"NEW LOWEST PRICE{prev}: {describe(cheapest, cur)}")
        (DATA / "best.json").write_text(json.dumps({**cheapest, "found_at": checked_at}, indent=2))
        notify(f"Beirut flight: new low {cheapest['price']:,} {cur}{prev}", describe(cheapest, cur))
    elif threshold and cheapest["price"] <= threshold:
        notify(f"Beirut flight under {threshold:,} {cur}: {cheapest['price']:,}", describe(cheapest, cur))
    else:
        log(f"Cheapest now {cheapest['price']:,} {cur}; best ever {best['price']:,} {cur} "
            f"(found {best.get('found_at', '?')}).")

    gh_out = os.environ.get("GITHUB_OUTPUT")
    if gh_out:
        with open(gh_out, "a") as fh:
            fh.write(f"new_low={'true' if new_low else 'false'}\n")
            fh.write(f"price={cheapest['price']}\n")
    return 0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--config", default=str(HERE / "config.json"))
    ap.add_argument("--once", action="store_true", help="run one sweep and exit")
    args = ap.parse_args()
    cfg = json.loads(Path(args.config).read_text())

    if args.once:
        sys.exit(run_once(cfg))

    hours = cfg.get("check_every_hours", 6)
    while True:
        try:
            run_once(cfg)
        except KeyboardInterrupt:
            raise
        except Exception as e:
            log(f"Sweep crashed, will retry next round: {e!r}")
        log(f"Sleeping {hours} h. Ctrl+C to stop.")
        time.sleep(hours * 3600)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nStopped.")
