# Home Chime

Home Chime is a family calendar display for a spare monitor and a Raspberry Pi. It shows a large clock, the date, the next event or when to leave for it, and a new question every hour. Drawn close-ups, live weather effects, and small surprises keep it interesting. It is only for looking at and makes no sound.

Everything runs on your own Pi. Events and names stay in a local database, and an admin page on the home network manages them.

## Quick start

Requires Node.js 22 or later. There are no packages to install.

```bash
git clone https://github.com/shzolly/home-chime.git
cd home-chime
cp .env.example .env
nano .env
chmod 600 .env
node --env-file=.env server.mjs
```

In Nano, set `HOME_CHIME_ADMIN_PASSWORD` and any optional keys from the [settings](#settings-in-env), save with `Ctrl+O` and `Enter`, and exit with `Ctrl+X`. Remove the lines of keys you don't have.

- **Display:** open `http://localhost:4173` on the Pi and press `F11` for full screen.
- **Admin:** open `http://<pi-address>:4173/admin` from any device on the home network. `hostname -I` on the Pi shows its address.

Stop the app with `Ctrl+C`.

### Update

Stop the app, then:

```bash
cd ~/home-chime
git pull
node --env-file=.env server.mjs
```

The display reloads itself within a minute or so after an update.

## What the display shows

| Time | Display |
| --- | --- |
| 6:00 AM to 9:00 AM | Clock, date with the weather, next event |
| 9:00 AM to 5:00 PM | Clock, date, next event and how many more follow |
| 5:00 PM to 9:30 PM | The same, then tomorrow's first event |
| 9:30 PM to 6:00 AM | Only a very dim clock, unless something is about to start |

- **Questions:** from 7 AM a new question, joke, riddle, or puzzle appears every hour, on busy and quiet days alike. An hour later its answer appears next to the following question. The last question comes at 8 PM and is answered at 9 PM.
- **Day line:** a line along the bottom runs from sunrise to sunset, with a light for each event.
- **Weather:** snow settles on the clock digits, rain splashes off them, and storms bring a soft flash.
- **Constellations:** every 15 minutes one of 12 crosses the sky, in random order.
- **Leaving:** a car waits at the bottom before it is time to leave and drives off when it is.

To preview a moment, add a time or weather to the address, for example `http://localhost:4173/?at=17:30&weather=snow`. `weather` can be `snow`, `rain`, `storm`, `sun`, or `cloud`. The preview starts with a constellation.

### Reminders

Reminders are on screen only. For an event away from home, a "Leave in 25 min" line appears 25 minutes before it is time to go. That time is the start of the event minus the driving time and the extra time set in Admin, 5 minutes by default. Other events, and those without a driving time, are announced ten minutes ahead.

Driving times need `GOOGLE_MAPS_API_KEY`. They are looked up when an event is saved and refreshed as departure approaches, at most every 15 minutes per event.

Events away from home also get a short weather tip, such as "36°F by then · Bring gloves". The tips are simple rules that run on the Pi.

## Admin page

**Events**
- "Add event" and "Edit" open a form for the person, title, date, times, and place. An end time before the start time means the next day.
- Leave the place empty for an event at home. With an address, the display says when to leave.
- An event can repeat every week. Editing or removing it changes every week.
- Finished events are kept under "Past events".

**Family**
- Each person has a name, a color, and an optional birthday without a year. On a birthday the background turns festive.
- Removing a person also deletes all of their events, past ones included. The page asks first and says how many there are. This cannot be undone.

**Settings**
- The home address for driving times, the extra time before leaving, and how often the weather updates. Changes save by themselves.

Signing in lasts 12 hours, or until the app restarts. A form that was open keeps what you typed while you sign in again.

## Backgrounds and questions

With `OPENAI_API_KEY`, Home Chime creates one new background at sunrise and one at sunset: a drawn close-up, such as dewy leaves or paper lanterns, that suits the season, the weather, and the time of day. Major U.S. and Chinese holidays show up in it too, and about one picture in four hides a small surprise. The display dims each picture as needed, so white text stays readable. The same key is used to write the hourly questions.

Without the key, or when OpenAI is unavailable, the display uses the six pictures in `public/assets/scenes` and a built-in list of questions.

## What leaves the Pi

| Service | What it receives |
| --- | --- |
| [Open-Meteo](https://open-meteo.com/) | The coordinates of the forecast location. No key is needed. |
| OpenAI, if a key is set | Season, weather, time of day, holiday, whether it is a birthday, and recent subjects and questions. Never events, names, or addresses. |
| Google Routes, if a key is set | The home address and the place of an event away from home. |

The keys never reach the browser.

## Settings in `.env`

| Name | Purpose |
| --- | --- |
| `HOME_CHIME_ADMIN_PASSWORD` | Password for the admin page. Without it the page stays closed. |
| `PORT` | Port of the app. Default `4173`. |
| `GOOGLE_MAPS_API_KEY` | Driving times with live traffic. |
| `OPENAI_API_KEY` | New backgrounds and questions. |
| `OPENAI_MODEL` | Text model for questions and background ideas. Default `gpt-6-luna`. |
| `HOME_CHIME_BACKGROUND_MODEL` | Image model. Default `gpt-image-2.5-flare`. |
| `HOME_CHIME_HOME_LOCATION` | Home address until one is saved in Admin. |
| `HOME_CHIME_DATA_DIR` | Folder that holds `data/`. Default is the project folder. |

Keep `.env` only on the Pi. Git ignores it, and the `data/` folder too.

The forecast location and time zone are fixed in the code: Princeton Junction, NJ, and Eastern Time. To use Home Chime elsewhere, change `home` in `lib/weather.mjs` and the `America/New_York` time zone in `lib/` and `public/moment.js`.

## Data

`data/home-chime.sqlite` holds the family, events, and admin settings. The same folder keeps the last weather, background, and questions, so the display can start without waiting for them.

## Optional: run in the background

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

### Update automatically from GitHub

This needs the service above. Instead of pulling by hand, install the bundled systemd timer. It checks GitHub every 15 minutes, fast-forwards the checkout when there are new commits, and restarts the service if it is running. It never starts a stopped dashboard. The wall display reloads itself within a minute because the build fingerprint changed.

```bash
cd ~/home-chime
sudo cp deploy/home-chime-update.service deploy/home-chime-update.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now home-chime-update.timer
systemctl list-timers home-chime-update.timer
```

If your Pi user or checkout differ from the defaults, edit `HOME_CHIME_APP_DIR`, `HOME_CHIME_APP_USER`, and `HOME_CHIME_SERVICE` in `/etc/systemd/system/home-chime-update.service`. The updater refuses to run when tracked files have local edits, so hand tuning on the Pi is never overwritten. Git runs as `HOME_CHIME_APP_USER`, so the checkout stays owned by that user.

Versions of `scripts/update.sh` that ran Git as root stopped with `detected dubious ownership` and could not update themselves. If that is in your log, run `git pull` once by hand. Follow the updater's output with `journalctl -u home-chime-update.service`.

## Development

```bash
npm test
```

| Path | Contents |
| --- | --- |
| `server.mjs` | Web server, admin API, and scheduled refreshes |
| `lib/` | Calendar, weather, traffic, backgrounds, questions, and storage |
| `public/` | The display (`index.html`, `app.js`, `moment.js`, `scene.js`) and the admin page (`admin.*`) |
| `deploy/`, `scripts/` | The automatic updater |
