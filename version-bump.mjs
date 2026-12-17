import { readFileSync, writeFileSync } from "fs";

const targetVersion = process.env.npm_package_version;

if (!targetVersion) {
  console.error("npm_package_version is not set; run this script through `npm version`.");
  process.exit(1);
}

// Read and validate both files before writing anything so a failure leaves the repo untouched.
let manifest, versions;
try {
  manifest = JSON.parse(readFileSync("manifest.json", "utf8"));
  versions = JSON.parse(readFileSync("versions.json", "utf8"));
} catch (error) {
  console.error(`Failed to read manifest.json or versions.json: ${error.message}`);
  process.exit(1);
}

const { minAppVersion } = manifest;

if (!minAppVersion) {
  console.error("manifest.json has no minAppVersion.");
  process.exit(1);
}

if (typeof versions !== "object" || versions === null || Array.isArray(versions)) {
  console.error("versions.json is not a JSON object.");
  process.exit(1);
}

manifest.version = targetVersion;
versions[targetVersion] = minAppVersion;

try {
  writeFileSync("manifest.json", JSON.stringify(manifest, null, "\t"));
  writeFileSync("versions.json", JSON.stringify(versions, null, "\t"));
} catch (error) {
  console.error(`Failed to write manifest.json or versions.json: ${error.message}`);
  process.exit(1);
}
