# Replay parser decision

Rifter reads metadata from a player's own completed League of Legends replays.
This step gives future replay processing a small, versioned interface before
any work on timeline events, clips or the 2D viewer. It does not establish
replay ownership: the calling application must verify that separately before
handing a file to the parser.

## Decision

Use a standalone Rust crate at `services/rofl-parser`, with an independent
metadata-only reader and no upstream parser dependency. The two candidates were
reviewed on 2026-12-24:

| Candidate                                                                                         | License and maintenance                                                                                                                                                                                                                                                                                                                                                     | Performance and integration                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [roflxd.cs](https://github.com/fraxiinus/roflxd.cs/tree/9921136947155ed7a162738d20e6107070813e1c) | MIT, not archived; GitHub reports last push on 2025-02-18. Provides ROFL and ROFL2 metadata readers.                                                                                                                                                                                                                                                                        | The metadata path reads sections without decoding the whole replay. Adopting it would introduce the .NET SDK/runtime and an additional build/deploy toolchain.                                                                     |
| [ROFL-X](https://github.com/Toastaspiring/ROFL-X/tree/88954be66da506f188fbd134944fdfd8334ad846)   | Not archived; last push on 2026-11-23. Its license text is MIT with explicit attribution and describes permission to build on Mowokuma's code; GitHub classifies the combined text as “Other.” [Mowokuma/ROFL](https://github.com/Mowokuma/ROFL) is archived and has no published license. Confirm downstream rights and attribution before vendoring or porting fork code. | Fits the monorepo's existing Cargo toolchain. Its broader packet/timeline scope is unnecessary for metadata. A fair throughput or memory comparison requires equivalent work on the same replay corpus; no such benchmark was run. |

Use roflxd.cs as a reference for the public byte layout, not as a runtime
dependency. The Rust reader seeks to the legacy header's metadata section or
the ROFL2 footer-described metadata section, reading at most 1 MiB of JSON
plus fixed-size headers rather than scanning a typical ~20 MB replay. Serde,
serde_json and thiserror are already present in the desktop lockfile and are
used here for typed JSON and errors. The crate does not inspect or decode the
gameplay payload, verify signatures, run a network service, or expose raw
metadata and player identifiers.

## JSON contract

The Rust `read_metadata` entry point accepts a seekable reader. Its serializable
success type emits exactly the following shape:

```json
{
  "schemaVersion": 1,
  "format": "rofl2",
  "gameVersion": "15.4.12",
  "durationMs": 1200000
}
```

- `format` is `rofl` or `rofl2`. `gameVersion` is a dotted numeric string,
  taken from legacy metadata or the ROFL2 header. `durationMs` is a positive
  integer number of milliseconds.
- Failed reads return a typed error instead of partial JSON: unsupported
  format, truncated input, invalid bounds/header, invalid metadata, or I/O
  failure. A successful read does not validate the gameplay payload.
- Timeline or clip data is outside v1. Reassess compatibility, licenses, Riot
  compliance and resource usage with patch-specific fixtures before extending
  the parser.

Run `cargo test --locked --manifest-path services/rofl-parser/Cargo.toml`.
Tests use synthetic bytes without real player IDs or a running client.
