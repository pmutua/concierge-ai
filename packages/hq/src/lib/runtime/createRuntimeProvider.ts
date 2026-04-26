import type { GatewayClient } from "@/lib/gateway/GatewayClient";
import { KynesRuntimeProvider } from "@/lib/runtime/kynes/provider";
import type { RuntimeProvider } from "@/lib/runtime/types";
import type { StudioGatewayAdapterType } from "@/lib/studio/settings";

export const createRuntimeProvider = (
  providerId: RuntimeProvider["id"] | StudioGatewayAdapterType,
  client: GatewayClient,
  runtimeUrl: string,
  bridgeToken?: string
): RuntimeProvider => {
  // Kynes HQ only supports the Kynes runtime provider.
  // All other provider types fall back to Kynes.
  void providerId;
  return new KynesRuntimeProvider(client, runtimeUrl, bridgeToken);
};
