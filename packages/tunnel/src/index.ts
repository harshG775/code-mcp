import type { UserConfig } from "@remote-harness/core/mcp/lib/user-config";
import { cloudflare } from "./cloudflare";
import { opentunnel } from "./opentunnel";

export type Tunnel = { url: string; close: () => Promise<void> };

export type TunnelProvider = (port: number, serverUrl?: string) => Promise<Tunnel>;

export type TunnelName = NonNullable<UserConfig["tunnel"]>;

export const providers: Record<TunnelName, TunnelProvider> = { opentunnel, cloudflare };
