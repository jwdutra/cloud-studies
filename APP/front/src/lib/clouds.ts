import type { CloudId } from "./types";

export interface CloudDefinition {
  id: CloudId;
  name: string;
  emulatorPort: number;
  apiUrl: string;
  swaggerUrl: string;
  consoleUrl: string;
}

function apiUrl(envValue: string | undefined, port: number): string {
  return (envValue ?? `http://localhost:${port}`).replace(/\/$/, "");
}

const awsApi = apiUrl(process.env.NEXT_PUBLIC_AWS_API_URL, 4010);
const azureApi = apiUrl(process.env.NEXT_PUBLIC_AZURE_API_URL, 4011);
const gcpApi = apiUrl(process.env.NEXT_PUBLIC_GCP_API_URL, 4012);
const ociApi = apiUrl(process.env.NEXT_PUBLIC_OCI_API_URL, 4013);

export const CLOUDS: CloudDefinition[] = [
  {
    id: "aws",
    name: "AWS",
    emulatorPort: 4566,
    apiUrl: awsApi,
    swaggerUrl: `${awsApi}/api`,
    consoleUrl: "http://localhost:4500/console/aws",
  },
  {
    id: "azure",
    name: "Azure",
    emulatorPort: 4577,
    apiUrl: azureApi,
    swaggerUrl: `${azureApi}/api`,
    consoleUrl: "http://localhost:4500/console/azure",
  },
  {
    id: "gcp",
    name: "GCP",
    emulatorPort: 4588,
    apiUrl: gcpApi,
    swaggerUrl: `${gcpApi}/api`,
    consoleUrl: "http://localhost:4500/console/gcp",
  },
  {
    id: "oci",
    name: "OCI",
    emulatorPort: 4599,
    apiUrl: ociApi,
    swaggerUrl: `${ociApi}/api`,
    consoleUrl: "http://localhost:4500/console/oci",
  },
];

export function cloudById(id: string | undefined): CloudDefinition | undefined {
  return CLOUDS.find((cloud) => cloud.id === id);
}
