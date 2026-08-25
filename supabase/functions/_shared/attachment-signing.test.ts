import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { ATTACHMENT_SIGNED_URL_TTL_SECONDS } from "./attachment-signing.ts";

test("attachment signing TTL is short and server-owned", () => {
  assert.equal(ATTACHMENT_SIGNED_URL_TTL_SECONDS, 300);
  assert.ok(ATTACHMENT_SIGNED_URL_TTL_SECONDS <= 300);

  const source = readFileSync(
    new URL("../sign-attachment-url/index.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    source,
    /createSignedUrl\(attachment\.storage_path, ATTACHMENT_SIGNED_URL_TTL_SECONDS\)/,
  );
  assert.doesNotMatch(source, /body\.(?:expiresIn|expires_in|ttl)/i);
  assert.match(source, /callerClient\s*\.from\("attachments"\)/);
});
