// Railway infrastructure as code (docs.railway.com/infrastructure-as-code): the one service of the
// game, its volume and its settings. `railway config plan` previews a change, `railway config apply`
// applies it. By hand, no CI: code deploys with `railway up`.
import { defineRailway, project, service, volume } from "railway/iac";

const REGION = "europe-west4";

export default defineRailway(() => {
  const data = volume("offmeta-data", { region: REGION, sizeMB: 1024 });
  const app = service("offmeta", {
    build: { builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    replicas: { [REGION]: 1 }, // one process: the database file and the rate limit are its own
    healthcheck: "/api/health",
    healthcheckTimeout: 120,
    deploy: {
      restartPolicyType: "ON_FAILURE",
      restartPolicyMaxRetries: 3,
      sleepApplication: false, // no cold start for judges
      limitOverride: { containers: { cpu: 1, memoryBytes: 512 * 1024 ** 2 } },
    },
    volumeMounts: { "/data": data },
    env: { TZ: "America/Los_Angeles" }, // when a new daily and a new board begin
  });
  return project("offmeta", { resources: [data, app] });
});
