export async function run(fn: () => Promise<string>) {
    try {
        return { content: [{ type: "text" as const, text: await fn() }] };
    } catch (error) {
        return {
            content: [{ type: "text" as const, text: error instanceof Error ? error.message : String(error) }],
            isError: true,
        };
    }
}
