# Settings and deploy

| Variable | Default | Meaning |
| -- | -- | -- |
| `PORT` | `8300` | Port of `offmeta serve` |
| `OFFMETA_DB` | `data/offmeta.sqlite` | Players, runs and what the crowd picked |
| `OFFMETA_CLIENT_IP_HEADER` | unset; `x-real-ip` in the image | Proxy header that names the client, for the limit of 60 new runs a minute per address |
| `TZ` | the system's | When the day of the board and the daily begins |

## Railway

One Docker image serves the web app and the API. Deploys are by hand, as for our other two apps.

**Once:** `npm install`, `railway login`, create the project, `railway link`, `railway config apply` ([.railway/railway.ts](../.railway/railway.ts): service `offmeta`, volume `offmeta-data` at `/data`, one replica), then generate a domain in the dashboard.

**Each time:** `railway up`, then check that `/api/health` answers `"status":"ok"`.

The board starts empty. The scores are on the volume and stay through a deploy. Keep credits on the account until judging ends on February 3, 2027.

To try the image locally:

```sh
podman build -t offmeta . && podman run --rm -p 8300:8300 offmeta
```
