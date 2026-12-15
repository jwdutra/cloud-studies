export interface FlociOptions {
  cloud: "aws" | "azure" | "gcp" | "oci";
  title: string;
  emulatorUrl: string;
  implementedServices?: readonly string[];
}

export const FLOCI_OPTIONS = "FLOCI_OPTIONS";
