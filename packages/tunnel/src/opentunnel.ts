import { create } from "@opentunnel/client";
import { APP_NAME } from "@remote-harness/core/constants";
import type { TunnelProvider } from "./index";

export const opentunnel: TunnelProvider = async (port) => {
    const client = create();
    try {
        const connection = await client.tunnel.connect({
            profile: APP_NAME,
            routes: { "@": `127.0.0.1:${port}` },
            onRouteConflict: "fail",
        });
        return {
            url: connection.urls["@"],
            close: async () => {
                await connection.close();
                await client.dispose();
            },
        };
    } catch (error) {
        await client.dispose();
        throw error;
    }
};
