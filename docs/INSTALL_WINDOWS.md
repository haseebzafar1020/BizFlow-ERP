# Install BizFlow ERP on a Windows shop laptop

Follow these steps from the project folder. Use a password you choose locally; never put a real password in this guide, a screenshot, or a message.

## 1. Install PostgreSQL and Node.js

1. Install PostgreSQL 19 for Windows. Include the command-line tools and pgAdmin 4, and choose a local password for the PostgreSQL administrator (`postgres`).
2. Install the current Node.js LTS Windows installer from [nodejs.org](https://nodejs.org/).
3. Open PowerShell and check that the tools are on `PATH`:

   ```powershell
   psql --version
   pg_dump --version
   node --version
   npm --version
   ```

   If `psql` or `pg_dump` is not found, add `C:\Program Files\PostgreSQL\19\bin` to the Windows `PATH`, then open a new PowerShell window.

## 2. Create the database and application user

Choose a strong password for `erp_user`. Replace `YOUR_CHOSEN_PASSWORD` below locally; do not save or share the replaced command.

### Using psql

From PowerShell, connect as the PostgreSQL administrator. Enter its password when prompted:

```powershell
psql -h localhost -p 5432 -U postgres -d postgres
```

At the `psql` prompt, run:

```sql
CREATE ROLE erp_user WITH LOGIN PASSWORD 'YOUR_CHOSEN_PASSWORD';
CREATE DATABASE erp_db OWNER erp_user;
GRANT ALL PRIVILEGES ON DATABASE erp_db TO erp_user;
\connect erp_db
GRANT ALL PRIVILEGES ON SCHEMA public TO erp_user;
```

Then leave psql:

```text
\q
```

### Using pgAdmin 4

1. Connect to the local PostgreSQL 19 server.
2. Open **Tools → Query Tool** on the `postgres` database. Run the first three SQL statements above. `CREATE DATABASE` must run outside a transaction.
3. Open a Query Tool connected to the new `erp_db` database and run:

   ```sql
   GRANT ALL PRIVILEGES ON SCHEMA public TO erp_user;
   ```

## 3. Create the tables

Run the schema snapshot once, from the project root, as the PostgreSQL administrator. This snapshot includes owner and grant statements, so use `postgres` for this restore:

```powershell
psql -h localhost -p 5432 -U postgres -d erp_db -v ON_ERROR_STOP=1 -f .\database\schema_snapshot.sql
```

If `database\schema_snapshot.sql` is not available, run all migration files from `001` through the latest file, in filename order, against this new database:

```powershell
Get-ChildItem .\database\migrations\*.sql | Sort-Object Name | ForEach-Object {
    psql -h localhost -p 5432 -U postgres -d erp_db -v ON_ERROR_STOP=1 -f $_.FullName
    if ($LASTEXITCODE -ne 0) { throw "Migration failed: $($_.Name)" }
}
psql -h localhost -p 5432 -U postgres -d erp_db -v ON_ERROR_STOP=1 -c "GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO erp_user;"
if ($LASTEXITCODE -ne 0) { throw "Could not grant table access to erp_user" }
psql -h localhost -p 5432 -U postgres -d erp_db -v ON_ERROR_STOP=1 -c "GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO erp_user;"
if ($LASTEXITCODE -ne 0) { throw "Could not grant sequence access to erp_user" }
psql -h localhost -p 5432 -U postgres -d erp_db -v ON_ERROR_STOP=1 -c "ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO erp_user;"
if ($LASTEXITCODE -ne 0) { throw "Could not set default table access for erp_user" }
psql -h localhost -p 5432 -U postgres -d erp_db -v ON_ERROR_STOP=1 -c "ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL PRIVILEGES ON SEQUENCES TO erp_user;"
if ($LASTEXITCODE -ne 0) { throw "Could not set default sequence access for erp_user" }
```

Use the snapshot **or** the ordered migrations, not both on the same empty database.

## 4. Configure the backend

From the project root, copy the sample settings and open the new local file:

```powershell
Copy-Item .\backend\.env.sample .\backend\.env
notepad .\backend\.env
```

Set `DATABASE_URL` to use the password you chose for `erp_user`:

```text
DATABASE_URL=postgresql://erp_user:YOUR_URL_ENCODED_PASSWORD@localhost:5432/erp_db
```

Percent-encode special characters in the password because characters such as `@`, `#`, `/`, `:`, `?`, and `%` have meaning in a URL. For example, `@` becomes `%40` and `#` becomes `%23`. To encode your own password locally in PowerShell, run:

```powershell
[uri]::EscapeDataString('PASTE_YOUR_PASSWORD_HERE')
```

Put the result in `.env` in place of `YOUR_URL_ENCODED_PASSWORD`. Do not put an actual password in this guide or commit `.env`.

Keep the sample `PG_DUMP_PATH` if PostgreSQL 19 is installed in its default folder:

```text
PG_DUMP_PATH=C:\Program Files\PostgreSQL\19\bin\pg_dump.exe
```

If PostgreSQL is installed elsewhere, set `PG_DUMP_PATH` to that installation's `pg_dump.exe`.

`BACKUP_DIR` is optional. To store backups in a Google Drive for desktop folder, set it to that folder's local synced path, quoted if it contains spaces:

```text
BACKUP_DIR="G:\My Drive\BizFlow ERP backups"
```

Make sure the folder exists and the Windows user running the app can write to it. Google Drive must be running and syncing for off-device copies.

## 5. Build the frontend and start the backend

Run these commands from the project root in PowerShell or Command Prompt:

```text
cd frontend
npm install
npm run build
cd ..\backend
npm install
npm start
```

Keep the backend terminal open. Open [http://localhost:5000](http://localhost:5000) in the browser. After the first build, you can start the shop with `start-shop.bat` in the project root.

## 6. Restore a backup without overwriting the live database

Always restore into a **new, empty database**. Do not restore over the active `erp_db`.

1. Choose a different database name, for example `erp_db_restore`.
2. Create it owned by `erp_user` from PowerShell. Enter the `postgres` password when prompted:

   ```powershell
   createdb -h localhost -p 5432 -U postgres -O erp_user erp_db_restore
   ```

3. Restore the selected `.dump` file as `postgres`. Replace the example path with the backup file's path:

   ```powershell
   pg_restore -h localhost -p 5432 -U postgres -d erp_db_restore --no-owner "G:\My Drive\BizFlow ERP backups\erp_db_YYYY-MM-DD_HHMMSS.dump"
   ```

4. Confirm the restored tables exist:

   ```powershell
   psql -h localhost -p 5432 -U erp_user -d erp_db_restore -c "\dt"
   ```

Keep the live `.env` pointed at `erp_db` unless you deliberately plan and verify a database switch.

## 7. Keep the laptop available

1. Keep the charger plugged in and place the laptop where its vents are not blocked.
2. Open **Control Panel → Power Options → Choose what closing the lid does**. Set **When I close the lid** to **Do nothing** (at least **Plugged in**).
3. In **Power Options → Change plan settings**, set **Put the computer to sleep** to **Never** while plugged in.
4. Open **Settings → Windows Update → Advanced options → Active hours** and set active hours to cover the shop's normal operating times.

## 8. Start automatically when you sign in

From the project root, double-click `install-startup.bat`. It creates a shortcut in the current Windows user's Startup folder and does not require administrator rights. To remove it later, double-click `uninstall-startup.bat`.

Windows starts the app when this user signs in. The laptop must still be powered on, connected to the network, and able to reach PostgreSQL.

## 9. Update the app later

From the project root, pull the latest `develop` changes:

```powershell
git pull
```

If the update includes migrations that have not yet been applied, back up the live database first, then run only those new migration files against `erp_db` in numeric order as `postgres`. For example:

```powershell
psql -h localhost -p 5432 -U postgres -d erp_db -v ON_ERROR_STOP=1 -f .\database\migrations\022_new_migration.sql
```

Use the actual new migration filename; do not rerun migrations already applied. Then rebuild the frontend and restart the backend:

```text
cd frontend
npm install
npm run build
cd ..\backend
npm install
npm start
```

Stop the old backend with **Ctrl+C** before starting it again.

## 10. If something fails

| Problem | What to check |
| --- | --- |
| `pg_dump failed` | Confirm `PG_DUMP_PATH` points to PostgreSQL 19's `pg_dump.exe`, the database is running, the `DATABASE_URL` password is URL-encoded correctly, and the backup folder is writable. |
| Port 5000 is busy | Close any extra BizFlow backend window. To find the listener, run `Get-NetTCPConnection -LocalPort 5000 -State Listen`; stop only the process you have identified as the old backend. |
| Cannot connect to the database | Check the PostgreSQL service, port `5432`, database/user names, database and `public` schema grants, and `DATABASE_URL`. Test login with `psql -h localhost -p 5432 -U erp_user -d erp_db -c "SELECT 1;"`. |
| Blank page | Rebuild from `frontend` with `npm run build`, check that `frontend\dist` exists, then restart the backend. Also check the backend terminal and the browser's developer console for errors. |
