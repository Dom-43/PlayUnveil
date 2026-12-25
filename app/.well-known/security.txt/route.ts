import { CONTACT_EMAIL, SECURITY_TXT_EXPIRES } from "@/lib/site";

// security.txt (RFC 9116): the standard place security researchers look for how to report a problem.
// Served at /.well-known/security.txt.
export function GET(request: Request) {
  const policyUrl = new URL("/security", request.url).toString();

  const body = [
    `Contact: mailto:${CONTACT_EMAIL}`,
    `Expires: ${SECURITY_TXT_EXPIRES}`,
    `Policy: ${policyUrl}`,
    "Preferred-Languages: en",
    "",
  ].join("\n");

  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
