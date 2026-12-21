# Deploying ProtoStack

ProtoStack is a stateless Next.js application: no database, no object storage, no
background workers. Any host that can run a Node.js process or an OCI container
can serve it.

## Choose a target

| Target | Cost | Container | Notes |
| :--- | :--- | :---: | :--- |
| GCP Compute Engine VM | Free tier / paid | optional | Full control; systemd + Caddy walkthrough below |
| Docker / Podman locally | Free | yes | Simplest way to verify the production image |
| GCP Cloud Run | Free tier | yes | Scales to zero; build args need a manual image build |
| Fly.io | Free allowance | yes | `fly.toml` included |
| Render | Free plan | yes | Sleeps when idle; `render.yaml` included |
| Koyeb / Railway / Northflank | Free allowances | yes | Dockerfile auto-detected |
| Oracle Cloud Always Free | Free ARM VM | yes | Use the arm64 image or build on the VM |
| Vercel | Free hobby | no | Native Next.js host; no config needed |
| Netlify | Free plan | optional | `netlify.toml` included; runtime support must track Next 16 |
| GitHub Pages / S3 | Free | no | Not suitable: dynamic API routes would be lost |

Free tiers change regularly; treat the table as a starting point, not a contract.

## Requirements

| Requirement | Value |
| :--- | :--- |
| Node.js | 20.19 or newer (22 LTS recommended) |
| Memory | 512 MB to run, 1–2 GB to build |
| Disk | ~500 MB for dependencies and build output |
| Outbound network | DNS (53) and HTTPS (443) for the live sandboxes |
| Inbound ports | 80/443 via a reverse proxy, or 3000 internally |

## Build-time vs runtime configuration

| Variable | When | Why |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SITE_URL` | **Build** | Baked into canonical URLs, Open Graph metadata, `sitemap.xml` and `robots.txt`. Rebuild to change it. |
| `NEXT_OUTPUT` | **Build** | Set to `standalone` when building the container image. |
| `HTTP_TEST_ALLOWED_HOSTS` | **Runtime** | Comma-separated allowlist for `/api/http-test`; read per request. |

If `NEXT_PUBLIC_SITE_URL` is omitted, the build uses `http://localhost:3000`.
The site still works, but canonical URLs and the sitemap will point at localhost.

## Health endpoint

`GET /api/health` returns:

```json
{ "status": "ok", "uptimeSeconds": 42, "timestamp": "2026-11-18T12:00:00.000Z" }
```

Use it for container health checks and platform probes. It exposes no versions,
hostnames or environment values.

---

## Docker

```bash
docker build \
  --build-arg NEXT_PUBLIC_SITE_URL=https://proto.example.com \
  -t protostack .

docker run --rm -p 3000:3000 \
  -e HTTP_TEST_ALLOWED_HOSTS=example.com,httpbin.org \
  protostack
```

Open <http://localhost:3000>.

The image is multi-stage, runs as a non-root user and uses Next.js standalone
output (approximately 200 MB). Because the app is served over plain HTTP in this
example, the image does not send HSTS or `upgrade-insecure-requests`; both switch
on automatically when `NEXT_PUBLIC_SITE_URL` starts with `https://`.

### Docker Compose

```bash
cp .env.example .env          # edit NEXT_PUBLIC_SITE_URL
docker compose up -d --build
docker compose logs -f
```

Change `PROTOSTACK_PORT` to publish a different host port.

### Prebuilt image

`.github/workflows/container.yml` publishes `ghcr.io/cyberlog69/protostack`
(`latest`, branch, SHA and semver tags) on pushes to `main` and on tags.

```bash
docker run --rm -p 3000:3000 ghcr.io/cyberlog69/protostack:latest
```

The published image is built with the default `http://localhost:3000` canonical
URL unless the repository variable `NEXT_PUBLIC_SITE_URL` is set. For a public
site, build your own image with the correct build argument.

GHCR packages are private by default even when the repository is public. To pull
anonymously, open the package settings on GitHub and change its visibility to
public, or authenticate with a personal access token that has `read:packages`.

### Continuous Deployment (CD) to Oracle VM

`.github/workflows/container.yml` builds the amd64 and arm64 images on matching native GitHub-hosted runners (`ubuntu-latest` and `ubuntu-24.04-arm`), publishes one multi-arch manifest, and automatically deploys updates to the Oracle VM via SSH on pushes to `main`.

To enable automatic deployment, configure these GitHub repository secrets under **Settings** ➔ **Secrets and variables** ➔ **Actions**:

- `ORACLE_VM_HOST`: The public IP or domain of your VM.
- `ORACLE_VM_USER`: The SSH user (defaults to `ubuntu`).
- `ORACLE_VM_KEY`: The private SSH key used to connect to the VM.

---

## Podman

The same Dockerfile works without changes.

```bash
podman build \
  --build-arg NEXT_PUBLIC_SITE_URL=https://proto.example.com \
  -t protostack .

podman run --rm -p 8080:3000 \
  -e HTTP_TEST_ALLOWED_HOSTS=example.com,httpbin.org \
  protostack
```

Rootless Podman cannot bind ports below 1024 by default, hence `8080`. Use a
reverse proxy (Caddy, Nginx) for 80/443.

### Podman Compose

```bash
podman-compose up -d --build
```

### Podman Quadlet (systemd-managed)

[`deploy/podman/protostack.container`](../deploy/podman/protostack.container) is a
Quadlet unit for rootless Podman 4.4+:

```bash
cp deploy/podman/protostack.container ~/.config/containers/systemd/
systemctl --user daemon-reload
systemctl --user enable --now protostack
systemctl --user status protostack
```

Set `Image=` to your own image if you build locally. `AutoUpdate=registry`
pulls newer images when `podman auto-update` runs. Keep the GHCR tag shown
above (`Image=ghcr.io/cyberlog69/protostack:latest`) when you want the CI deploy
workflow to roll out new builds; if the Quadlet unit points at a local image
tag instead, restarts keep serving that stale local image and the workflow now
fails the deploy check for mismatched running image IDs.

---

## GCP Compute Engine VM

```bash
# Node 22 on Ubuntu/Debian
sudo apt update && sudo apt install -y git curl
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

sudo mkdir -p /opt/protostack && sudo chown "$USER" /opt/protostack
git clone https://github.com/cyberlog69/ProtoStack.git /opt/protostack
cd /opt/protostack

printf 'NEXT_PUBLIC_SITE_URL=https://proto.example.com\nHTTP_TEST_ALLOWED_HOSTS=example.com,httpbin.org\n' > .env.production
npm ci
npm run build
npm start -- -H 127.0.0.1 -p 3000
```

`/etc/systemd/system/protostack.service`:

```ini
[Unit]
Description=ProtoStack
After=network.target

[Service]
Type=simple
User=proto
WorkingDirectory=/opt/protostack
Environment=NODE_ENV=production
ExecStart=/usr/bin/npm start -- -H 127.0.0.1 -p 3000
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Caddy on the same VM terminates TLS automatically:

```
proto.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

Open only 80/443 in the VPC firewall:

```bash
gcloud compute firewall-rules create allow-web \
  --allow tcp:80,tcp:443 --target-tags=http-server
gcloud compute instances add-tags YOUR_VM --tags=http-server --zone=YOUR_ZONE
```

A 1 GB `e2-micro` builds the site only with swap enabled; `e2-small` is safer.

### GCP Cloud Run

Cloud Run builds from the Dockerfile and scales to zero.

```bash
gcloud run deploy protostack \
  --source . \
  --region europe-west1 \
  --port 3000 \
  --memory 512Mi \
  --allow-unauthenticated
```

Cloud Run does not pass build arguments from `--set-env-vars`. If canonical URLs
matter, build and push the image yourself with
`--build-arg NEXT_PUBLIC_SITE_URL=https://your-service.run.app`, then deploy that
image with `gcloud run deploy --image`.

---

## Fly.io

```bash
fly launch --no-deploy --copy-config
# edit fly.toml: app name and the NEXT_PUBLIC_SITE_URL build arg
fly deploy
fly open
```

`fly.toml` includes a `/api/health` check and stops machines when idle.

## Render

Commit `render.yaml` and create a Blueprint in the Render dashboard. The free
plan sleeps when idle. Replace the placeholder service URL in `render.yaml` with
the real one after the first deploy so canonical URLs are correct.

## Railway, Koyeb, Northflank

All three detect the `Dockerfile` automatically. When creating the service:

- expose port **3000**
- health check path **`/api/health`** (where supported)
- set `HTTP_TEST_ALLOWED_HOSTS` at runtime
- pass `NEXT_PUBLIC_SITE_URL` as a build argument if the platform supports it;
  otherwise the canonical URL falls back to localhost

## Oracle Cloud Always Free

The Always Free Ampere A1 VM is arm64. Use the published multi-arch image:

```bash
podman run -d --name protostack -p 8080:3000 \
  -e HTTP_TEST_ALLOWED_HOSTS=example.com,httpbin.org \
  ghcr.io/cyberlog69/protostack:latest
```

or build on the VM with `podman build -t protostack .`. The Quadlet unit above
works on arm64 without changes.

### Connect to the Oracle VM with the SSH helper

`scripts/oracle-vm.ps1` (run with `npm run vm`) wraps the Windows OpenSSH
client for this VM. It only calls `ssh` and `scp`; it does not contact GitHub or
store the private key.

1. Keep the private key outside the repository, for example in
   `C:\Users\<you>\.ssh\oracle_vm.key`. `.gitignore` excludes `*.key`, `*.pem`,
   `*.ppk`, `id_*` and the local config, but a key inside the working tree is
   still easier to leak through zips, backups or `git add -f`.
2. Save the connection details once. The local config is written to
   `scripts\oracle-vm.config.json`, which is gitignored:

   ```powershell
   npm run vm -- setup
   ```

   You can also copy `scripts/oracle-vm.config.example.json` to
   `scripts\oracle-vm.config.json` and edit it. `setup -Force` overwrites an
   existing config without asking.
3. Connect, run a command, or copy files:

   ```powershell
   npm run vm
   npm run vm -- run "podman ps"
   npm run vm -- upload .\local.txt /home/ubuntu/local.txt
   npm run vm -- download /home/ubuntu/local.txt .\local.txt
   npm run vm -- connect -DryRun
   ```

   `-Recursive` copies folders with upload or download. `-DryRun` prints the
   `ssh` or `scp` command without running it.

Settings resolve in this order: parameters (`-VmHost`, `-User`, `-KeyPath`,
`-Port`), environment variables (`ORACLE_VM_HOST`, `ORACLE_VM_USER`,
`ORACLE_VM_KEY`, `ORACLE_VM_PORT`, `ORACLE_VM_CONFIG`),
`scripts\oracle-vm.config.json`, then defaults (`ubuntu`, port `22`). The
environment variable names match the deployment workflow secrets.

The helper refuses to run when the key is tracked by git or sits inside the
repository without an ignore rule, and warns when a key inside the repository
appears in git history. `.gitignore` cannot remove a key that was already
committed or pushed: rotate and revoke the old key in Oracle Cloud, update the
`ORACLE_VM_KEY` repository secret if it was exposed, and use the new key.

### Automatic weekly system updates with ntfy notifications

[`deploy/oracle-vm`](../deploy/oracle-vm) contains a script and systemd units
that run `apt-get update` and a non-interactive `apt-get upgrade` every Monday
at 03:30 UTC (with a random delay of up to 15 minutes, and catch-up after
downtime). Each run logs to `/var/log/protostack-update.log` and sends one ntfy
push notification: success with the package count and reboot status, or failure
with the failed step and the last log lines. If a reboot is required and
`REBOOT_IF_REQUIRED="true"`, a reboot is scheduled one minute after the update.

The ntfy topic and token stay on the VM in `/etc/protostack-update.env`
(root-owned, mode `0600`) and are never committed:

```bash
NTFY_URL="https://ntfy.sh/your-private-topic"
NTFY_TOKEN=""
REBOOT_IF_REQUIRED="true"
```

Use an unguessable topic on `ntfy.sh`, or your own ntfy server URL, and
subscribe to that topic in the ntfy mobile app. `NTFY_TOKEN` is optional.

Copy the three files to the VM (for example with `npm run vm -- upload` or
`vm.cmd upload` when running from the helper folder), then install:

```bash
sudo install -m 0755 /tmp/protostack-system-update.sh /usr/local/sbin/protostack-system-update
sudo install -m 0644 /tmp/protostack-update.service /etc/systemd/system/protostack-update.service
sudo install -m 0644 /tmp/protostack-update.timer /etc/systemd/system/protostack-update.timer
sudoedit /etc/protostack-update.env
sudo chmod 0600 /etc/protostack-update.env
sudo systemctl daemon-reload
sudo systemctl enable --now protostack-update.timer
sudo protostack-system-update --test-notify
```

Check the schedule and logs with:

```bash
systemctl list-timers protostack-update.timer
sudo journalctl -u protostack-update.service -n 50
sudo cat /var/log/protostack-update.log
```

`protostack-system-update --no-reboot` runs the update without scheduling a
reboot. `protostack-system-update --test-notify` sends a test notification.
Set `REBOOT_IF_REQUIRED="false"` to only report that a reboot is required.

### Ubuntu Pro ESM Apps on the VM

Standard Ubuntu 24.04 security maintenance covers the Main and Restricted
repositories. Universe packages such as `podman` and `buildah` get newer
security fixes through Ubuntu Pro **ESM Apps**. The free personal Ubuntu Pro
subscription covers up to 5 machines. The token belongs to your Ubuntu One
account: do not commit it or pass it in a way that saves it to shell history.

Attach the VM once using the browser-assisted flow (no token to paste):

```bash
sudo pro attach --no-auto-enable
sudo pro enable esm-apps
sudo pro enable esm-infra   # optional; extends Main/Restricted support to 2034
sudo apt update
sudo apt upgrade
```

`sudo pro attach` prints a link/code to open in a browser on your computer or
phone; sign in with Ubuntu One and confirm the attach. If you prefer a token
from <https://ubuntu.com/pro/dashboard>, `sudo pro attach TOKEN` works and
auto-enables the recommended services, including `esm-apps` and `esm-infra`.

Verify with `pro status` and `pro security-status`. Once `esm-apps` is enabled,
the weekly `protostack-update.timer` run includes ESM Apps updates
automatically and reports them in the ntfy notification.

## Vercel

Import the repository; no extra configuration is required. Set
`NEXT_PUBLIC_SITE_URL` to the production domain before the first build.

## Netlify

`netlify.toml` enables Netlify's Next.js runtime. If that runtime does not yet
support the installed Next.js version, deploy the container image instead.

## GitHub Pages, S3 static hosting

Not suitable as-is: the site has three dynamic API routes (`/api/dns`,
`/api/http-demo`, `/api/http-test`) and server-rendered metadata. A static export
would lose the DNS resolver and HTTP sandbox.

---

## Operational notes

- **Canonical URL is build-time.** Each environment needs its own build if its
  public origin differs.
- **Rate limiting is per process and in memory.** A single container or VM is
  fine; horizontally scaled deployments multiply the effective limit per IP.
- **No persistent state.** Progress, bookmarks and quiz scores live in the
  visitor's browser. Containers can be replaced freely.
- **Outbound access required.** The DNS resolver and HTTP sandbox need outbound
  DNS/HTTPS. Air-gapped deployments lose those two sandboxes but the rest of the
  site works.
- **Proxy headers.** Rate limiting reads `X-Forwarded-For` / `X-Real-IP`; make
  sure your proxy overwrites them rather than appending client-supplied values.
- **TLS is expected in production.** Put Caddy, Nginx, a cloud load balancer or a
  platform edge in front. HSTS is only emitted when `NEXT_PUBLIC_SITE_URL` is
  HTTPS.
- **Free tiers change.** Provider limits and availability are outside this
  repository; check them before relying on a free instance for a class or demo.
