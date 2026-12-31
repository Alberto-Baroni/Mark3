# Code signing policy

Mark3 is an offline Markdown editor for Windows and Linux x64. The [release page](https://github.com/Alberto-Baroni/Mark3/releases) contains the Windows installer, portable ZIP, Linux packages and information about each version. The [privacy policy](PRIVACY.md) describes optional network access, local storage and uninstallation.

## Release signatures

Windows version 1.9.2 uses Ed25519 for the update manifest and detached installer and ZIP signatures. [Verification instructions](README.md#publishing-a-signed-release) are in the README. These signatures do not establish Windows Authenticode trust. Check each release for signature availability. Linux packages use SHA-256 checksums and are unsigned.

## Proposed Authenticode signing

The project is preparing an application to SignPath Foundation. No Foundation certificate has been issued to Mark3. The following attribution will apply only to releases actually signed through the program.

> Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/)

Only the Mark3 NSIS installer is in scope. Mark3 does not request signatures for Electron, third-party executables or DLLs, the portable ZIP or files supplied by users. The Foundation would be the certificate publisher. Check each release's notes for the signing method actually used.

## People and responsibilities

| Role | Maintainer | Responsibility |
| --- | --- | --- |
| Author and committer | [Alberto Baroni (@alkaloon)](https://github.com/alkaloon) | Maintains Mark3, its repository and build scripts. |
| Reviewer | [@alkaloon](https://github.com/alkaloon) | Reviews every outside contribution before merging, including dependency and workflow changes. |
| Signing approver | [@alkaloon](https://github.com/alkaloon) | Checks release provenance, tag, test results, metadata and scope before manually approving each signing request in SignPath. |

Mark3 currently has one maintainer. The same person holds all three roles. The GitHub Actions submitter has no approval role. Anyone with repository or SignPath team access must use multi-factor authentication on both services where applicable.

## Release controls

1. Review the changes, license inventory and release notes. The numeric release tag must match the package version.
2. Build from the tagged source on GitHub-hosted Windows runners using the [Windows workflow](.github/workflows/windows.yml). Pull requests run tests without signing credentials. Regular builds do not request signatures.
3. For an approved project, explicitly dispatch signing on the version tag. The signing job receives only the ID of the installer artifact from the same run and the version. SignPath must verify the GitHub origin and enforce the [installer metadata restrictions](.github/signpath/installer.xml).
4. The approver reviews each request in SignPath. Reject unexpected actors, unreviewed sources, version differences or a wider signing scope. Check the returned Authenticode signature and publisher before publishing.
5. Produce the Ed25519 manifest and detached signatures from the final release bytes on a trusted machine. The Ed25519 private key stays off GitHub Actions. Only a maintainer may publish the release after checking the uploaded files.

Report unexpected signatures or release discrepancies to the maintainer. Suspend signing, investigate reports and cooperate with the Foundation if a release or account may have been compromised.
