export type CloudId = "aws" | "azure" | "gcp" | "oci";

export interface ServiceState {
  name: string;
  state: string;
  implemented?: boolean;
}

export interface HealthResponse {
  cloud: CloudId;
  status: "up" | "down";
  version: string | null;
  edition: string | null;
  emulatorUrl: string;
  targetMode?: "local" | "cloud";
  targetUrl?: string;
  detail?: string | null;
  serviceCount: number;
  services: ServiceState[];
}

export interface TargetView {
  mode: "local" | "cloud";
  localUrl: string;
  endpoint: string;
  region: string;
  accessKeyId: string;
  hasSecret: boolean;
  activeUrl: string;
  file: string;
}

export interface ServiceResponse {
  cloud: CloudId;
  name: string;
  state: string;
  implemented: boolean;
}
