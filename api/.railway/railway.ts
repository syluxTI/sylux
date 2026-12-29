import { defineRailway, project, service } from "railway/iac";
export const partial = "api";
export default defineRailway(() => {
  const api = service("api", {
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    start: "/usr/local/bin/sylux-api",
    healthcheck: "/healthz",
    healthcheckTimeout: 30,
    replicas: { "sfo": 1 },
  });

  return project("sylux", {
    variables: { managed: false },
    resources: [api],
  });
});
