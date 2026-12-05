# AIPI OpenAI MCP proof of concept

This is a deliberately isolated proof of concept:

AIPI-Lite -> Streamable HTTP MCP -> OpenAI Responses API

It has no Local Brain v12, Notion, email, calendar, file, shell, or write-back access.

## Secrets

Set these on the hosting platform, never in the AIPI configuration or source repository:

- `OPENAI_API_KEY`: your OpenAI API key.
- `MCP_BEARER_TOKEN`: a separate long random token used only between AIPI and this MCP service.
- `OPENAI_MODEL`: defaults to `gpt-5.2`; change it if your OpenAI account does not provide that model.

## Endpoint

The deployed MCP endpoint will be `https://<scrubbed-url-domain>/mcp%60 and the health endpoint will be `https://<scrubbed-url-domain>/health%60.

## AIPI configuration

After deployment and health verification, configure a Streamable MCP server with the deployed `/mcp` URL and an `Authorization: Bearer ...` header containing the separate MCP bearer token.

Do not put the OpenAI API key in AIPI. Use only the separate MCP bearer token there.

## Security boundary

This is a single-user proof of concept with a static bearer token. Before exposing personal data or consequential tools, replace it with a standards-based authorization design and add request logging, rate limits, origin/host validation, secret rotation, and abuse controls.
