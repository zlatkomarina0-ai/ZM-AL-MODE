/**
 * AS HERC — initial Cloudflare Worker scaffold.
 * This is not a live queue yet. It intentionally does not accept/store jobs
 * until authenticated intake and persistent storage are configured.
 */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/health") {
      return Response.json({
        ok: true,
        service: "AS-HERC",
        stage: "foundation",
        deployedProcessing: false,
        integrations: {
          gemini: false,
          parliament1: false,
          parliament2: false,
          copilot: false,
          chatgpt: false
        }
      }, { headers: corsHeaders() });
    }

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    return Response.json({
      ok: false,
      error: "NOT_CONFIGURED",
      message: "AS HERC job intake is not enabled until authentication and persistent storage are configured."
    }, { status: 501, headers: corsHeaders() });
  }
};

function corsHeaders() {
  return {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization"
  };
}
