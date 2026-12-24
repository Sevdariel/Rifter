use serde::{Deserialize, Serialize};
use std::io::{self, Read, Seek, SeekFrom};

const LEGACY_HEADER_BYTES: u64 = 288;
const ROFL2_HEADER_BYTES: u64 = 29;
const METADATA_LIMIT: u64 = 1024 * 1024;

#[derive(Debug, thiserror::Error)]
pub enum ParseError {
    #[error("cannot read replay")]
    Io(#[source] io::Error),
    #[error("unsupported replay format")]
    UnsupportedFormat,
    #[error("incomplete replay header or metadata")]
    Truncated,
    #[error("invalid replay header or metadata bounds")]
    InvalidHeader,
    #[error("invalid replay metadata")]
    InvalidMetadata,
}

impl From<io::Error> for ParseError {
    fn from(error: io::Error) -> Self {
        if error.kind() == io::ErrorKind::UnexpectedEof {
            Self::Truncated
        } else {
            Self::Io(error)
        }
    }
}

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Format {
    Rofl,
    Rofl2,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReplayMetadata {
    schema_version: u8,
    format: Format,
    game_version: String,
    duration_ms: u64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PublicMetadata {
    game_length: u64,
    game_version: Option<String>,
}

pub fn read_metadata(mut replay: impl Read + Seek) -> Result<ReplayMetadata, ParseError> {
    let file_len = replay.seek(SeekFrom::End(0))?;
    let magic = read_at::<6>(&mut replay, 0)?;
    let (format, offset, length, version) = match &magic {
        b"RIOT\0\0" => {
            let header_len = u64::from(u16::from_le_bytes(read_at(&mut replay, 262)?));
            let declared_len = read_u32(&mut replay, 264)?;
            let offset = read_u32(&mut replay, 268)?;
            let length = read_u32(&mut replay, 272)?;
            if declared_len > file_len {
                return Err(ParseError::Truncated);
            }
            if header_len < LEGACY_HEADER_BYTES || header_len > offset || declared_len != file_len {
                return Err(ParseError::InvalidHeader);
            }
            (Format::Rofl, offset, length, None)
        }
        b"RIOT\x02\0" => {
            let footer = file_len
                .checked_sub(4)
                .filter(|&offset| offset >= ROFL2_HEADER_BYTES)
                .ok_or(ParseError::Truncated)?;
            let length = read_u32(&mut replay, footer)?;
            let offset = footer
                .checked_sub(length)
                .filter(|&offset| offset >= ROFL2_HEADER_BYTES)
                .ok_or(ParseError::InvalidHeader)?;
            let version = read_at::<14>(&mut replay, 15)?;
            let version = std::str::from_utf8(&version)
                .map_err(|_| ParseError::InvalidHeader)?
                .trim_end_matches(['\0', ' '])
                .to_owned();
            (Format::Rofl2, offset, length, Some(version))
        }
        _ => return Err(ParseError::UnsupportedFormat),
    };
    if !(1..=METADATA_LIMIT).contains(&length) || offset + length > file_len {
        return Err(ParseError::InvalidHeader);
    }
    let mut bytes = vec![0; length as usize];
    replay.seek(SeekFrom::Start(offset))?;
    replay.read_exact(&mut bytes)?;
    let raw: PublicMetadata =
        serde_json::from_slice(&bytes).map_err(|_| ParseError::InvalidMetadata)?;
    let game_version = version
        .or(raw.game_version)
        .filter(|value| {
            value.len() <= 64
                && value.contains('.')
                && value
                    .split('.')
                    .all(|part| !part.is_empty() && part.bytes().all(|byte| byte.is_ascii_digit()))
        })
        .ok_or(ParseError::InvalidMetadata)?;
    if raw.game_length == 0 || raw.game_length > u64::from(u32::MAX) {
        return Err(ParseError::InvalidMetadata);
    }
    Ok(ReplayMetadata {
        schema_version: 1,
        format,
        game_version,
        duration_ms: raw.game_length,
    })
}

fn read_u32(replay: &mut (impl Read + Seek), offset: u64) -> Result<u64, ParseError> {
    Ok(u64::from(u32::from_le_bytes(read_at(replay, offset)?)))
}

fn read_at<const N: usize>(
    replay: &mut (impl Read + Seek),
    offset: u64,
) -> Result<[u8; N], ParseError> {
    let mut bytes = [0; N];
    replay.seek(SeekFrom::Start(offset))?;
    replay.read_exact(&mut bytes)?;
    Ok(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    fn legacy(metadata: &[u8]) -> Vec<u8> {
        let mut replay = vec![0; 288];
        replay[..6].copy_from_slice(b"RIOT\0\0");
        replay[262..264].copy_from_slice(&288u16.to_le_bytes());
        replay[264..268].copy_from_slice(&(288 + metadata.len() as u32).to_le_bytes());
        replay[268..272].copy_from_slice(&288u32.to_le_bytes());
        replay[272..276].copy_from_slice(&(metadata.len() as u32).to_le_bytes());
        replay.extend(metadata);
        replay
    }

    fn rofl2(metadata: &[u8]) -> Vec<u8> {
        let mut replay = vec![0; 64];
        replay[..6].copy_from_slice(b"RIOT\x02\0");
        replay[15..22].copy_from_slice(b"15.4.12");
        replay.extend(metadata);
        replay.extend((metadata.len() as u32).to_le_bytes());
        replay
    }

    #[test]
    fn serializes_only_allowlisted_legacy_metadata() -> Result<(), Box<dyn std::error::Error>> {
        let bytes = legacy(
            br#"{"gameLength":1200000,"gameVersion":"12.7.1","statsJson":"fixture player"}"#,
        );
        let result = read_metadata(Cursor::new(bytes))?;
        assert_eq!(
            serde_json::to_value(result)?,
            serde_json::json!({"schemaVersion":1,"format":"rofl","gameVersion":"12.7.1","durationMs":1200000})
        );
        Ok(())
    }

    #[test]
    fn reads_rofl2_header_and_footer() -> Result<(), ParseError> {
        let bytes = rofl2(br#"{"gameLength":60000,"gameVersion":"0.0"}"#);
        let result = read_metadata(Cursor::new(bytes))?;
        assert_eq!(result.format, Format::Rofl2);
        assert_eq!(result.game_version, "15.4.12");
        assert_eq!(result.duration_ms, 60_000);
        Ok(())
    }

    #[test]
    fn rejects_unknown_truncated_or_oversized_input() {
        assert!(matches!(
            read_metadata(Cursor::new([])),
            Err(ParseError::Truncated)
        ));
        assert!(matches!(
            read_metadata(Cursor::new(b"RIOT\x09\0")),
            Err(ParseError::UnsupportedFormat)
        ));
        let mut bytes = legacy(b"{}");
        bytes.pop();
        assert!(matches!(
            read_metadata(Cursor::new(bytes)),
            Err(ParseError::Truncated)
        ));
        let mut bytes = rofl2(b"{}");
        let end = bytes.len();
        bytes[end - 4..].copy_from_slice(&u32::MAX.to_le_bytes());
        assert!(matches!(
            read_metadata(Cursor::new(bytes)),
            Err(ParseError::InvalidHeader)
        ));
        let bytes = rofl2(&vec![b' '; METADATA_LIMIT as usize + 1]);
        assert!(matches!(
            read_metadata(Cursor::new(bytes)),
            Err(ParseError::InvalidHeader)
        ));
    }

    #[test]
    fn rejects_invalid_json_and_incomplete_metadata() {
        for bytes in [b"{".as_slice(), b"{}", br#"{"gameLength":0}"#] {
            assert!(matches!(
                read_metadata(Cursor::new(rofl2(bytes))),
                Err(ParseError::InvalidMetadata)
            ));
        }
    }
}
