# Windows release checklist

## Local verification

Use Node.js 24 or later on Windows x64. Run `npm ci`, `npm test` and the relevant UI tests. For acceptance testing, install Pandoc or run [tools/pandoc.ps1](../tools/pandoc.ps1) to download and verify the development copy. Set `$env:MARK3_TEST_MOBI='1'` if Calibre is available and MOBI should be tested. The package excludes both applications.

Close running copies of the unpacked app. Use `npm run package -- --preview` for a test build, or add `--dir` to skip archive creation. The [packager](../tools/package.cjs) builds the renderer, main process and worker bundles. It checks licenses, dictionaries and third-party sources before archiving. Keep the version pins in [third-party.cjs](../tools/third-party.cjs) and [third-party.json](../tools/third-party.json) aligned with the lockfile. Delete and repopulate only the affected cache entry under `build/third-party-cache` if a verified download was interrupted. Never disable a hash check.

## Prepare a version

1. Set the same stable numeric version in both package files. Add notes in `docs/mark3-X.Y.Z.md`. Review the changes, tests, dependencies and [code signing policy](../CODE_SIGNING.md).
2. Push the reviewed commit and matching numeric tag, without a leading v. Preserve released tags. Only tags containing the workflow can use it. The first demonstration [Windows build](https://github.com/Alberto-Baroni/Mark3/actions/runs/52709893763) ran after the 1.9.1 release.
3. Review the [Actions run](https://github.com/Alberto-Baroni/Mark3/actions/workflows/windows.yml). Pull requests run tests. Pushes to main and release tags also build the packages. GitHub-hosted Windows runners upload the NSIS installer and portable ZIP as separate artifacts retained for seven days.

## Set up SignPath after acceptance

No SignPath account, token or certificate is supplied by the repository. Review the [Foundation conditions](https://signpath.org/terms) and [GitHub connector instructions](https://docs.signpath.io/trusted-build-systems/github). Use MFA for all project accounts. Grant the official SignPath GitHub App access to this repository only. Link the GitHub.com trusted build system to the project. Enforce this repository and the tagged Windows workflow as the authorized origin. Require manual approval by the maintainer for each production signing request. The CI identity must have submitter permissions only.

Import [installer.xml](../.github/signpath/installer.xml) into the SignPath project and validate it in the portal before enabling signing. Its ZIP wrapper corresponds to the Actions artifact. The sole signing target is the Mark3 installer whose name, product and file versions must match the submitted version. Do not select third-party binaries.

In **Settings → Environments → signpath**, keep the required maintainer review and the tag-only deployment rule. Set the following values using identifiers issued or confirmed by SignPath.

| Environment setting | Value |
| --- | --- |
| Secret `SIGNPATH_API_TOKEN` | Submitter API token |
| Variable `SIGNPATH_ORGANIZATION_ID` | Organization ID |
| Variable `SIGNPATH_PROJECT_SLUG` | Project slug |
| Variable `SIGNPATH_SIGNING_POLICY_SLUG` | Policy slug requiring approval |
| Variable `SIGNPATH_ARTIFACT_CONFIGURATION_SLUG` | Slug of the validated installer configuration |

Never paste tokens into issues, workflow inputs, commits or public logs. The Ed25519 key stays on a trusted signing workstation.

## Sign the final bytes

- **Without SignPath**, run `npm run package` on the trusted signing machine. It creates local packages in `release` and uses the existing Ed25519 key if present. A build without that key cannot produce a new signed manifest. Check for stale files.
- **With SignPath**, dispatch **Windows build and signing** on the exact release tag and select **Request SignPath approval**. Approve the GitHub environment only after checking the commit. Review the SignPath request separately within the one-hour workflow wait. The workflow checks the signature, publisher and metadata, then uploads the returned EXE. It never publishes a release.
- Download the signed installer and portable artifacts from that same run. Extract the outer Actions archives into a clean `release` folder, preserving the actual portable ZIP. Verify the EXE with `Get-AuthenticodeSignature` and compare the SHA-256 with the signing job output. Use the same trusted tag locally, run `npm run build` and generate Ed25519 signatures **after** Authenticode signing. Do not rebuild the installer.

```powershell
node -e "const v=require('./package.json').version;require('./tools/sign-release.cjs')('release/Mark3-Setup-'+v+'.exe',v,'release/Mark3-'+v+'-win.zip')"
```

The signing script loads `%LOCALAPPDATA%\Mark3Release\signing.pem` or the file specified by `MARK3_SIGNING_KEY`. It checks signatures against [the pinned public key](../desktop/updates.ts). Never upload the private key. Use a matching unpacked build in `release/win-unpacked` for `node tests/updates.cjs`. Verify both detached signatures using the [README instructions](../README.md#publishing-a-signed-release).

## Publish

Upload the installer, matching portable ZIP, two detached signatures and `mark3-update.json` to one draft. Include the app description, actual signing status and links titled **Code signing policy** and **Privacy policy** pointing to the current policies. Use the Foundation credit only for releases it signed. Check all five uploaded digests before marking the release stable. The updater reads the EXE and manifest from the latest public release. Keep their exact filenames. It does not use `latest.yml`.

For synchronized folders, copy the EXE first and replace the manifest after synchronization. For manual upgrades, close Mark3 and run the matching `Aggiorna Mark3 X.Y.Z.cmd` beside its installer if available. It passes `--updated` to preserve the installation directory and shortcuts. Do not uninstall first.
