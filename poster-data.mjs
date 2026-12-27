import { Failure } from "./schemas.mjs";
export function decodePoster(encoded) {
  let bytes = Buffer.from(encoded, "base64");
  const invalid = () => {
    throw new Failure(400, "Invalid poster image");
  };
  if (
    bytes.length < 30 ||
    bytes.length > 2097152 ||
    bytes.toString("base64") !== encoded
  )
    invalid();
  // Chromium wraps the opaque frame with an sRGB profile. Discard that profile.
  if (bytes.length >= 68 && bytes.toString("latin1", 12, 16) === "VP8X") {
    if (
      bytes.readUInt32LE(4) !== bytes.length - 8 ||
      bytes.readUInt32LE(16) !== 10 ||
      bytes[20] !== 32 ||
      bytes.toString("latin1", 30, 34) !== "ICCP"
    )
      invalid();
    const size = bytes.readUInt32LE(34);
    const start = 38 + size + (size % 2);
    if (start + 18 > bytes.length) invalid();
    bytes = Buffer.concat([bytes.subarray(0, 12), bytes.subarray(start)]);
    bytes.writeUInt32LE(bytes.length - 8, 4);
  }
  // Accept only the single, opaque VP8 frame emitted by the creation canvas.
  if (
    bytes.toString("latin1", 0, 4) !== "RIFF" ||
    bytes.readUInt32LE(4) !== bytes.length - 8 ||
    bytes.toString("latin1", 8, 16) !== "WEBPVP8 " ||
    bytes.readUInt32LE(16) + (bytes.readUInt32LE(16) % 2) !==
      bytes.length - 20 ||
    bytes.readUIntLE(23, 3) !== 0x2a019d
  )
    invalid();
  for (const offset of [26, 28]) {
    const n = bytes.readUInt16LE(offset);
    if (!n || n > 2048) invalid();
  }
  return bytes;
}
