import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { PDFArray, PDFDict, PDFHexString, PDFName, PDFRawStream, PDFStream, PDFString, type PDFDocument, type PDFObject } from "pdf-lib";

/**
 * Password protection, which pdf-lib doesn't do: AES-256 as set out in
 * ISO 32000-2, 7.6 ("revision 6"), which every current PDF reader opens.
 */

const NO_IV = Buffer.alloc(16);

function aes(name: string, key: Buffer, iv: Buffer | null, data: Buffer, padding = false): Buffer {
  const cipher = createCipheriv(name, key, iv);
  cipher.setAutoPadding(padding);
  return Buffer.concat([cipher.update(data), cipher.final()]);
}

/** Algorithm 2.B: a slow hash, so that guessing passwords takes long. */
function hash(password: Buffer, salt: Buffer, user = Buffer.alloc(0)): Buffer {
  let key = createHash("sha256").update(password).update(salt).update(user).digest();
  let last = 0;
  for (let round = 0; round < 64 || last > round - 32; round++) {
    const block = Buffer.concat([password, key, user]);
    const mixed = aes("aes-128-cbc", key.subarray(0, 16), key.subarray(16, 32), Buffer.concat(Array<Buffer>(64).fill(block)));
    const kind = mixed.subarray(0, 16).reduce((sum, byte) => sum + byte, 0) % 3;
    key = createHash(["sha256", "sha384", "sha512"][kind]!).update(mixed).digest();
    last = mixed.at(-1)!;
  }
  return key.subarray(0, 32);
}

const hex = (bytes: Uint8Array) => PDFHexString.of(Buffer.from(bytes).toString("hex"));

/** Encrypts everything in the document. Save it afterwards without object streams. */
export async function encryptPdf(doc: PDFDocument, typed: string): Promise<void> {
  // Fonts and pictures are only written out now.
  await doc.flush();
  const password = Buffer.from(typed.normalize("NFKC"), "utf-8").subarray(0, 127);
  const fileKey = randomBytes(32);
  const encrypt = (bytes: Uint8Array) => {
    const iv = randomBytes(16);
    return Buffer.concat([iv, aes("aes-256-cbc", fileKey, iv, Buffer.from(bytes), true)]);
  };

  const protect = (object: PDFObject): PDFObject => {
    if (object instanceof PDFString || object instanceof PDFHexString) return hex(encrypt(object.asBytes()));
    if (object instanceof PDFArray) for (let i = 0; i < object.size(); i++) object.set(i, protect(object.get(i)));
    else if (object instanceof PDFDict) for (const [key, value] of object.entries()) object.set(key, protect(value));
    return object;
  };
  const { context } = doc;
  for (const [ref, object] of context.enumerateIndirectObjects()) {
    if (object instanceof PDFStream) {
      const contents = encrypt(object.getContents());
      protect(object.dict);
      context.assign(ref, PDFRawStream.of(object.dict, contents));
    } else context.assign(ref, protect(object));
  }

  const [userCheck, userSalt, ownerCheck, ownerSalt] = Array.from({ length: 4 }, () => randomBytes(8)) as [Buffer, Buffer, Buffer, Buffer];
  const user = Buffer.concat([hash(password, userCheck), userCheck, userSalt]);
  const owner = Buffer.concat([hash(password, ownerCheck, user), ownerCheck, ownerSalt]);
  const wrap = (key: Buffer) => aes("aes-256-cbc", key, NO_IV, fileKey);
  /** Everything allowed once it is open: printing, copying and changing. */
  const allowed = -4;
  const permissions = Buffer.concat([Buffer.alloc(4), Buffer.from([255, 255, 255, 255]), Buffer.from("Tadb"), randomBytes(4)]);
  permissions.writeInt32LE(allowed, 0);

  const filter = context.obj({ StdCF: context.obj({ CFM: "AESV3", AuthEvent: "DocOpen", Length: 32 }) });
  const dict = context.obj({ Filter: "Standard", V: 5, R: 6, Length: 256, P: allowed, StmF: "StdCF", StrF: "StdCF", CF: filter, EncryptMetadata: true });
  const entries = { O: owner, U: user, OE: wrap(hash(password, ownerSalt, user)), UE: wrap(hash(password, userSalt)), Perms: aes("aes-256-ecb", fileKey, null, permissions) };
  for (const [name, bytes] of Object.entries(entries)) dict.set(PDFName.of(name), hex(bytes));
  context.trailerInfo.Encrypt = context.register(dict);
  const id = hex(randomBytes(16));
  context.trailerInfo.ID = context.obj([id, id]);
}
