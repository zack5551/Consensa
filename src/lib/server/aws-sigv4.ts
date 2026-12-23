import "server-only";
import { createHash, createHmac } from "node:crypto";

/**
 * AWS Signature Version 4 for one JSON POST, written out here instead of pulling in the AWS SDK for a single call.
 * It follows AWS's published algorithm (docs.aws.amazon.com/IAM/latest/UserGuide/reference_sigv4-create-signed-request.html)
 * and is checked against AWS's own test vector in tests/unit/aws-sigv4.test.ts.
 */
export type AwsCredentials = { accessKeyId: string; secretAccessKey: string; sessionToken?: string };

const sha256 = (data: string) => createHash("sha256").update(data, "utf8").digest("hex");
const hmac = (key: Buffer | string, data: string) => createHmac("sha256", key).update(data, "utf8").digest();

/** "20261223T155700Z" */
export function amzDate(now: Date): string {
  return now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/**
 * Headers to send, Authorization included. `headers` are signed as given (names lower-cased); `host` and
 * `x-amz-date` are added. Path and query are assumed already canonical (we only ever POST to "/").
 */
export function signRequest({
  method,
  host,
  path = "/",
  query = "",
  headers,
  body,
  region,
  service,
  credentials,
  now = new Date(),
}: {
  method: string;
  host: string;
  path?: string;
  query?: string;
  headers: Record<string, string>;
  body: string;
  region: string;
  service: string;
  credentials: AwsCredentials;
  now?: Date;
}): Record<string, string> {
  const date = amzDate(now);
  const day = date.slice(0, 8);
  const all: Record<string, string> = { host, "x-amz-date": date };
  for (const [k, v] of Object.entries(headers)) all[k.toLowerCase()] = v;
  if (credentials.sessionToken) all["x-amz-security-token"] = credentials.sessionToken;
  const names = Object.keys(all).sort();
  const canonicalHeaders = names.map((n) => `${n}:${all[n]!.trim().replace(/\s+/g, " ")}\n`).join("");
  const signedHeaders = names.join(";");
  const canonicalRequest = [method, path, query, canonicalHeaders, signedHeaders, sha256(body)].join("\n");
  const scope = `${day}/${region}/${service}/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", date, scope, sha256(canonicalRequest)].join("\n");
  const key = hmac(hmac(hmac(hmac(`AWS4${credentials.secretAccessKey}`, day), region), service), "aws4_request");
  const signature = createHmac("sha256", key).update(toSign, "utf8").digest("hex");
  // fetch sets Host itself; everything else signed goes out as signed.
  const rest = Object.fromEntries(Object.entries(all).filter(([n]) => n !== "host"));
  return { ...rest, authorization: `AWS4-HMAC-SHA256 Credential=${credentials.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}` };
}
