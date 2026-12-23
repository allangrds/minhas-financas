# Minhas finanças

A personal finance app for a couple, built to run at home. It runs on one Mac and is used from any browser on the home network. All data lives in a single SQLite file on that Mac (`data/financas.db`), so nothing goes to the cloud.

![Overview](docs/screenshots/overview.png)

> The app UI is in Brazilian Portuguese. The screenshots in this README use fictional demo data.

## Features

- **Income and expenses** per month, with a filter by person (everyone, or one of the two users) and by category.
- **Monthly overview**: what was left, what was earned and spent, and how much room remains under a spending limit (a percentage of income that you choose).
- **Essential expenses**: mark categories like housing, groceries and health as essential to see how much of the limit they take.
- **Credit cards** with closing and due days. Purchases can be split into installments, and each one lands on the correct invoice. A 12-month chart compares upcoming invoices with income and the spending limit.
- **Savings goals** with deposits and withdrawals, a forecast of when the goal is reached, and an optional target date. The saved amount never goes negative.
- **Categories** for income and expenses (rename, add, delete).
- **Import expenses** from a `.json` file, with undo.
- **Two users**, each with their own login. The owner of a record is always the logged-in user.
- **Automatic backups** of the database on every start.
- Works on desktop and phone (layout tested at 390 px wide).

## Screenshots

| Income | Expenses |
|---|---|
| ![Income](docs/screenshots/income.png) | ![Expenses](docs/screenshots/expenses.png) |

| Credit cards | Goals |
|---|---|
| ![Cards](docs/screenshots/cards.png) | ![Goals](docs/screenshots/goals.png) |

| Categories | Mobile |
|---|---|
| ![Categories](docs/screenshots/categories.png) | <img src="docs/screenshots/overview-mobile.png" width="240" alt="Overview on mobile"> <img src="docs/screenshots/goals-mobile.png" width="240" alt="Goals on mobile"> |

## Tech stack

Node 26, Next.js 16 (App Router), React 19, SQLite (`better-sqlite3`) with Drizzle ORM, Tailwind CSS 4, Zod, Vitest. Production runs in Docker.

## Quick start

All commands run from the project folder. `make` with no arguments lists every shortcut.

```bash
make install   # first time only (needs Node 26)
make dev       # http://localhost:3081, reloads on change; Ctrl+C to stop
```

If `make install` complains about the Node version, run `nvm install && nvm use`.

## Development vs. production

| | Development | Production |
|---|---|---|
| Purpose | write code and see changes instantly | day-to-day use |
| Command | `make dev` | `make up` |
| Address | http://localhost:3081 | http://localhost:3080 |
| Database | `data/` (real data, same as production) | `data/` (real data) |
| Requires | Node 26 | Docker Desktop running |

Both use the same database (`data/`), so the same logins work and what you enter in one shows up in the other. Both can run at the same time. Careful: `make dev` changes real data.

| Command | What it does |
|---|---|
| `make check` | type-checks and runs the tests |
| `make test` | runs the tests only |
| `make db-generate` | generates a migration after changing `src/db/schema.ts` |

### Project conventions

Every code change follows TDD (red, green, refactor) and must pass `make check` before `make up`. Business rules live in `src/domain/` (pure functions) and `src/server/ops.ts` (in-memory database in tests), never in the UI. See `CLAUDE.md` for the details.

## Users

The app ships without accounts. Each person creates their own with the app running:

```bash
make user
```

It asks for a **name** (as shown in the app), a **username** (to sign in) and a **password** (at least 8 characters, hidden while typing). To change a password or name, run it again with the same username. Passwords are not stored in any file, only their hashes in the database.

## Production: keep it running (one-time setup)

**1. Start the app.** Open Docker Desktop, then:

```bash
make up
make user   # once for each person
```

You can close the Terminal. The app comes back on its own whenever Docker starts. To ship a code change, run `make check` and then `make up` again.

**2. Start Docker at login.** Docker Desktop → Settings → General → enable **Start Docker Desktop when you sign in to your computer**.

**3. Stop the Mac from sleeping** (by default it sleeps after 1 minute, which cuts off access). With the Mac plugged in:

```bash
make no-sleep   # asks for your Mac password
```

This applies only while plugged in; the screen still turns off. To undo: `make sleep`.

**Limits that still apply**

- Closing the laptop lid puts it to sleep (unless an external monitor is connected).
- After a reboot you must **log in to your account** (the disk is encrypted). The app only comes back after that.

### Everyday commands

Open **http://localhost:3080** and sign in.

| To | Command |
|---|---|
| Check that it is running | `make status` (should show `Up`) |
| See error messages | `make logs` |
| Stop | `make stop` |
| Start again or update | `make up` |
| Restart | `make restart` |
| Show network addresses | `make ip` |

In Docker Desktop it appears under **Containers** as `financas-pessoais`.

## Access from another device on your home network

**Step 1 – Same network.** The other device must be on the same Wi-Fi (or cable) and the same router. A **guest** network will not work because it isolates devices.

**Step 2 – On the other device**, open a browser and go to:

```
http://<your-mac-name>.local:3080
```

`make ip` prints the exact address. Use `http://`, not `https`. If you see the login page, skip to step 6.

**Step 3 – If it does not open, use the Mac's IP.** On the Mac:

```bash
make ip
```

You will see something like `192.168.1.20`. On the other device, open `http://` + that number + `:3080`. The IP can change, so see step 5. If nothing is printed, look in System Settings → Wi-Fi → Details → IP address.

**Step 4 – If it still does not open, allow it in the Mac firewall.** System Settings → Network → Firewall → Options:

- turn off **Block all incoming connections**;
- if **Docker** is in the list, set it to **Allow incoming connections** (and click **Allow** if the Mac asks).

To test from Windows, run in PowerShell: `Test-NetConnection <mac-ip> -Port 3080`. `TcpTestSucceeded : True` means the network is fine.

**Step 5 – Pin the IP (recommended if you use the number).** The router may change the Mac's IP. In your router's admin page, find **DHCP → address reservation** and reserve the current IP for the Mac (the option name varies by router). On the Mac, under Wi-Fi → Details, set "Private Wi-Fi address" to **Fixed** or off, otherwise the reservation will not hold.

**Step 6 – Sign in and bookmark.** Each person signs in with their own username and password (created with `make user`) and bookmarks the page. On a phone (same Wi-Fi) the address is the same; use "Add to Home Screen".

## Security

- The connection is **plain HTTP, without encryption**. That is fine for a home network. **Do not forward port 3080 on your router** to the internet.
- While the app is running, anyone on the same network as the Mac (including public Wi-Fi if you take the laptop out) can see the login page. Away from home, stop it with `make stop`.
- After 5 wrong passwords a user is locked for 15 minutes. To unlock sooner: `make restart`.
- To reach the app from outside your home in the future, use a VPN such as Tailscale instead of opening ports.

## Backups

Every time the app starts, a copy of the database goes to `data/backups/` (the 30 most recent are kept). To make one now:

```bash
make backup
```

These copies are on the same disk, so from time to time copy the `data` folder to cloud storage or an external drive.

To restore a copy (replace the file name):

```bash
make stop
cp data/backups/financas-YYYY-MM-DD....db data/financas.db
make up
```

## Importing expenses (.json)

Open the **Saídas** tab and use **Importar arquivo**. The expected file format is described on that screen ("Formato do arquivo"). An import can be undone.

## Removing the app

| I want to | Command | Data |
|---|---|---|
| Just stop it | `make stop` | kept |
| Remove the app from Docker | `make down` | kept (come back with `make up`) |
| **Remove everything** | `make remove-all` | **deleted** |

`make remove-all` asks you to type `APAGAR` ("delete"). It removes the container, the image, `data/` (with backups), `data-dev/`, `node_modules` and build files. Before that it saves one last copy of the database in your home folder (`~/financas-ultima-copia-....db`); delete that file too if you do not want to keep anything.

Afterwards, to undo the Mac tweaks:

1. `make sleep` (lets the Mac sleep again);
2. Docker Desktop → Settings → General → turn off start at login, if you only used it for this app;
3. if you reserved an IP on your router, remove the reservation;
4. to delete the code as well, move the project folder to the Trash.
