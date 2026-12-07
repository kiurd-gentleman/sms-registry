import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { toolsForToken } from "@/server/ai/tool-bridge";

/*
 * MCP endpoint for the Codex engine (D-144). Not for browsers or staff: only a Codex process started by this server
 * for one agent run can use it, with that run's bearer token (see server/ai/tool-bridge.ts). It serves exactly the
 * tools of that run. Stateless: each request builds a small server for its token.
 */
export const dynamic = "force-dynamic";

async function handle(req: Request) {
  const auth = req.headers.get("authorization");
  const tools = toolsForToken(auth?.startsWith("Bearer ") ? auth.slice(7).trim() : null);
  if (!tools) return Response.json({ error: { code: "UNAUTHENTICATED", message: "Unknown or expired tool session." } }, { status: 401 });

  const server = new McpServer({ name: "registry", version: "1.0.0" });
  for (const t of tools) {
    server.registerTool(t.name, { description: t.description, inputSchema: t.schema.shape }, async (args: unknown) => {
      const input = t.schema.safeParse(args ?? {});
      if (!input.success) return { isError: true, content: [{ type: "text" as const, text: `Invalid input: ${input.error.issues.map((i) => i.message).join("; ")}` }] };
      try {
        const text = await (t.run as (i: unknown) => Promise<string>)(input.data);
        return { content: [{ type: "text" as const, text }] };
      } catch (e) {
        return { isError: true, content: [{ type: "text" as const, text: e instanceof Error ? e.message : "Tool failed." }] };
      }
    });
  }
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    return await transport.handleRequest(req);
  } finally {
    await server.close();
  }
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
