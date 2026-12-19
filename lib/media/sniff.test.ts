import { expect, it } from "vitest";
import { sniffAudio, sniffImage } from "./sniff";

const bytes = (s: string) => new TextEncoder().encode(s);

it("recognises the files we accept and nothing else", () => {
  expect(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))?.ext).toBe("jpg");
  expect(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))?.ext).toBe("png");
  expect(sniffImage(bytes("RIFF0000WEBP"))?.ext).toBe("webp");
  expect(sniffAudio(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]))?.ext).toBe(
    "webm",
  );
  expect(sniffAudio(bytes("0000ftypM4A "))?.ext).toBe("m4a");
  expect(sniffAudio(bytes("OggS"))?.ext).toBe("ogg");
  for (const bad of ["<svg onload=alert(1)>", "<html>", "", "MZ"]) {
    expect(sniffImage(bytes(bad))).toBeNull();
    expect(sniffAudio(bytes(bad))).toBeNull();
  }
});
