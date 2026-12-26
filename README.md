# Home Chime

Home Chime is a local, Raspberry Pi-friendly family calendar display. It shows a large clock, the date, and the next event or a reminder to leave, and a new question every hour. A drawn close-up, live weather effects, and small surprises keep it interesting. It makes no sound.

## Run locally

Requires Node.js 22 or later.

```powershell
node --env-file=.env server.mjs
```

Open `http://localhost:4173`. Set `PORT` if the Pi needs a different local port.

## Admin at home

Set `HOME_CHIME_ADMIN_PASSWORD` before starting. Then open `http://<pi-address>:4173/admin` from a device on the home network. The admin console stores family members, calendar events, locations, weekly recurrence, and reminder lead times in `data/home-chime.sqlite`. Upcoming events come first, in the order they happen; finished ones are folded under "Past events". Leave the location empty for an event at home. Settings save as soon as you change them.

## Weather and reminders

Weather comes directly from [Open-Meteo](https://open-meteo.com/) for Princeton Junction, NJ (ZIP 08550). It refreshes every ten minutes and retains the last successful result during a brief provider outage. No weather API key or MCP service is required.

The dashboard refreshes the schedule every minute. For an event away from home, a "Leave in 25 min" line appears 25 minutes before it is time to go: the driving time plus the household buffer (5 minutes by default) before the start. Other events are announced ten minutes ahead. With `GOOGLE_MAPS_API_KEY` set, the server refreshes live traffic as departure approaches, at most every 15 minutes per event.

Events away from home also get a short weather tip, such as "36°F by then · Bring gloves". The tips are simple rules that run on the Pi.

## What the display shows

| Time | Display |
| --- | --- |
| 6:00 AM to 9:00 AM | Clock, date with the weather, next event |
| 9:00 AM to 5:00 PM | Clock, date, next event and how many more follow |
| 5:00 PM to 9:30 PM | The same, then tomorrow's first event |
| 9:30 PM to 6:00 AM | Only a very dim clock, unless it is time to leave |

- A line along the bottom runs from sunrise to sunset, with a light for each event.
- Snow settles on the clock digits, rain splashes off them, and storms bring a soft flash.
- Every 15 minutes a constellation crosses the sky: one of 12, in random order. A car waits at the bottom before it is time to leave and drives off when it is.
- From 7 AM a new question, joke, riddle, or puzzle appears every hour, on busy and quiet days alike. An hour later its answer appears next to the following question. The last question comes at 8 PM and is answered at 9 PM. `OPENAI_MODEL` writes them; without an API key a built-in list is used.

Add a time or weather to the address to preview it, for example `http://localhost:4173/?at=17:30&weather=snow`. The preview starts with a constellation. `weather` can be `snow`, `rain`, `storm`, `sun`, or `cloud`.

`GET /api/theme` includes a build fingerprint. When an update changes it, the page reloads itself once.

## Sunrise and sunset generated backgrounds

If `OPENAI_API_KEY` is present, Home Chime requests one low-quality WebP image from the OpenAI Images API at the local sunrise and sunset times supplied by Open-Meteo. Each picture is a close-up, such as dewy leaves or paper lanterns, that suits the season, the weather, and day or night. The text model in `OPENAI_MODEL` (default `gpt-6-luna`) invents each subject from the season, weather, holiday, and recent subjects; it never receives the schedule, names, or location. If it is unavailable, a built-in list is used. Recent subjects are not repeated, and about one picture in four hides a small surprise. The style is a clean illustration with a slight cartoon charm. The prompt keeps the subject in the corners and also reflects major U.S. and Chinese holidays and any birthday saved in Admin. Before showing a picture, the dashboard measures its brightness and dims it as needed so white text stays readable. It keeps the image at `data/dashboard-background.webp` and reuses it until the next sunrise or sunset. The API key never reaches the browser.

In Admin, choose a birthday for each family member. The year is intentionally not stored; birthdays only influence the celebratory dashboard atmosphere.

Optional settings:

```ini
OPENAI_API_KEY=your-api-key
HOME_CHIME_BACKGROUND_MODEL=gpt-image-2.5-flare
```

If image generation is unavailable, the dashboard uses the six pictures in `public/assets/scenes`, chosen by time of day and weather.

## Raspberry Pi deployment

Home Chime requires Node.js 22 or later. Keep the `.env` file only on the Pi; it contains your admin password and any API keys and is intentionally excluded from Git.

### Install the app on the Pi

```bash
cd ~
git clone https://github.com/shzolly/home-chime.git
cd home-chime
npm install
cp .env.example .env
nano .env
chmod 600 .env
```

Enter `HOME_CHIME_ADMIN_PASSWORD` in `.env`, plus `OPENAI_API_KEY` if you want generated backgrounds. Save Nano with `Ctrl+O`, press `Enter`, then exit with `Ctrl+X`.

### Run manually in a terminal

Use this for a first test or when you are making changes:

```bash
cd ~/home-chime
npm test
node --env-file=.env server.mjs
```

Open `http://localhost:4173` on the Pi. To manage Home Chime from another device on the same home network, find the Pi address with `hostname -I` and open `http://<pi-address>:4173/admin`.

Stop a manual run with `Ctrl+C`.

### Run as a service

The service keeps Home Chime running in the background once you start it. It does not start with the Pi unless you turn that on.

Create the service definition:

```bash
sudo nano /etc/systemd/system/home-chime.service
```

Paste the following. If your Pi user or project directory is different, replace `pi` and `/home/pi/home-chime` with the correct values. The Node.js path below is correct for a standard NodeSource installation; confirm it with `which node` if needed.

```ini
[Unit]
Description=Home Chime Dashboard
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=pi
WorkingDirectory=/home/pi/home-chime
EnvironmentFile=/home/pi/home-chime/.env
ExecStart=/usr/bin/node /home/pi/home-chime/server.mjs
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Save with `Ctrl+O`, press `Enter`, then exit with `Ctrl+X`. Then start the service:

```bash
sudo systemctl daemon-reload
sudo systemctl start home-chime
sudo systemctl status home-chime
```

`active (running)` confirms it is working. After the Pi restarts, run `sudo systemctl start home-chime` again when you want the dashboard.

To start it with the Pi instead, run `sudo systemctl enable home-chime`. To turn that off again, run `sudo systemctl disable home-chime`; a dashboard that is already running keeps running.

Useful service commands:

```bash
sudo systemctl restart home-chime
sudo systemctl stop home-chime
sudo systemctl status home-chime
journalctl -u home-chime -f
```

### Deploy a later update

```bash
cd ~/home-chime
git pull
npm install
sudo systemctl restart home-chime
```

### Update automatically from GitHub

Instead of pulling by hand, install the bundled systemd timer. It checks GitHub every 15 minutes, fast-forwards the checkout when there are new commits, and restarts the service if it is running. It never starts a stopped dashboard. The wall display reloads itself within a minute because the build fingerprint changed.

```bash
cd ~/home-chime
sudo cp deploy/home-chime-update.service deploy/home-chime-update.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now home-chime-update.timer
systemctl list-timers home-chime-update.timer
```

If your Pi user or checkout differ from the defaults, edit `HOME_CHIME_APP_DIR`, `HOME_CHIME_APP_USER`, and `HOME_CHIME_SERVICE` in `/etc/systemd/system/home-chime-update.service`. The updater refuses to run when tracked files have local edits, so hand tuning on the Pi is never overwritten. Git runs as `HOME_CHIME_APP_USER`, so the checkout stays owned by that user.

Versions of `scripts/update.sh` that ran Git as root stopped with `detected dubious ownership` and could not update themselves. If that is in your log, run the manual update above once. Follow the updater's output with `journalctl -u home-chime-update.service`.

For the dedicated monitor, start the service and then open `http://localhost:4173` in Chromium kiosk mode.
