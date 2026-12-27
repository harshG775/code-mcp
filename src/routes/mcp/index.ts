import {
    createMcpHandler,
    hostHeaderValidationResponse,
    localhostAllowedHostnames,
    localhostAllowedOrigins,
    originValidationResponse,
} from "@modelcontextprotocol/server";
import { createFileRoute } from "@tanstack/react-router";
import { createMcpServer } from "#/packages/mcp/server";

const handler = createMcpHandler(createMcpServer);

function handleMcpRequest(request: Request) {
    return (
        hostHeaderValidationResponse(request, localhostAllowedHostnames()) ??
        originValidationResponse(request, localhostAllowedOrigins()) ??
        handler.fetch(request)
    );
}

export const Route = createFileRoute("/mcp/")({
    server: {
        handlers: {
            ANY: ({ request }) => handleMcpRequest(request),
        },
    },
});
