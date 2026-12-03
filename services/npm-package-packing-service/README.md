# npm package packing service

`inspectNpmPackageCarriers(directory)` is available from
`@red-cup-engineering/npm-package-packing-service/inspect-carriers`.
It observes the file paths npm would
select in an independent root with offline, scripts-disabled dry-run packing.
The receipt includes the observed npm CLI version. Callers that use empty
inventory markers provide the original package and ignore metadata and verify
the final archive’s paths and bytes against their source receipt.

The parent section’s `/pack-npm-package` export packs one **already projected**
carrier directory into an explicit destination. It runs `npm pack`
with lifecycle scripts disabled, uses a per-call cache outside both caller
directories, accepts exactly one tarball from npm's JSON report, and verifies
that the named result is a regular `.tgz` file contained by that destination.

```js
import { packNpmPackage } from "@red-cup-engineering/npm-package-engineering-services-section/pack-npm-package";

const artifact = await packNpmPackage({
  type: "NpmPackagePackingRequest",
  version: 1,
  carrierDirectory: "/work/projected-carrier",
  destinationDirectory: "/work/artifacts",
});
// { artifactPath: "/work/artifacts/customer-package-1.0.0.tgz", filename: "customer-package-1.0.0.tgz" }
```

The service deliberately does not project source files or manifests, choose
release candidates, measure artifacts, or create registry metadata. Callers
must perform those separate responsibilities before or after this boundary.
For tests, pass an `execute(command, args, options)` function; failures use
`NpmPackagePackingError` with stable `code` values.
