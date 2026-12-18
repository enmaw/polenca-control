// formato: "POLENCA-BACKUP-1\n" + iv(12) + tag(16) + cifra(gzip)
import { createCipheriv, createHash, createHmac, randomBytes } from "node:crypto";

export const BACKUP_MAGIC = "POLENCA-BACKUP-1\n";

export function backupExternoConfigurado(
  env: Record<string, string | undefined> = process.env,
) {
  return Boolean(
    env.BACKUP_S3_ENDPOINT?.startsWith("https://") &&
      env.BACKUP_S3_BUCKET &&
      env.BACKUP_S3_ACCESS_KEY_ID &&
      env.BACKUP_S3_SECRET_ACCESS_KEY &&
      chaveBackup(env),
  );
}

function chaveBackup(env: Record<string, string | undefined>): Buffer | null {
  const bruto = env.BACKUP_ENCRYPTION_KEY?.trim();
  if (!bruto) return null;
  try {
    const chave = Buffer.from(bruto, "base64");
    return chave.length === 32 ? chave : null;
  } catch {
    return null;
  }
}

export function cifrarBackup(
  gzip: Buffer,
  env: Record<string, string | undefined> = process.env,
): Buffer | null {
  const chave = chaveBackup(env);
  if (!chave) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", chave, iv);
  const cifra = Buffer.concat([cipher.update(gzip), cipher.final()]);
  return Buffer.concat([
    Buffer.from(BACKUP_MAGIC, "utf8"),
    iv,
    cipher.getAuthTag(),
    cifra,
  ]);
}

const sha256hex = (dados: Buffer | string) =>
  createHash("sha256").update(dados).digest("hex");
const hmac = (chave: Buffer | string, dados: string) =>
  createHmac("sha256", chave).update(dados).digest();

export function assinarPutS3(opts: {
  endpoint: string;
  bucket: string;
  key: string;
  body: Buffer;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  agora?: Date;
}) {
  const url = new URL(
    `${opts.endpoint.replace(/\/$/, "")}/${opts.bucket}/${opts.key
      .split("/")
      .map(encodeURIComponent)
      .join("/")}`,
  );
  const agora = opts.agora ?? new Date();
  const amzDate = agora.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dia = amzDate.slice(0, 8);
  const payloadHash = sha256hex(opts.body);
  const headers: Record<string, string> = {
    host: url.host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  const signedHeaders = Object.keys(headers).sort().join(";");
  const canonicalHeaders = Object.keys(headers)
    .sort()
    .map((h) => `${h}:${headers[h]}\n`)
    .join("");
  const canonicalRequest = [
    "PUT",
    url.pathname,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");
  const scope = `${dia}/${opts.region}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    sha256hex(canonicalRequest),
  ].join("\n");
  const kDate = hmac(`AWS4${opts.secretAccessKey}`, dia);
  const kRegion = hmac(kDate, opts.region);
  const kService = hmac(kRegion, "s3");
  const kSigning = hmac(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning)
    .update(stringToSign)
    .digest("hex");
  return {
    url: url.toString(),
    headers: {
      ...headers,
      authorization:
        `AWS4-HMAC-SHA256 Credential=${opts.accessKeyId}/${scope}, ` +
        `SignedHeaders=${signedHeaders}, Signature=${signature}`,
      "content-type": "application/octet-stream",
    },
  };
}

export async function enviarBackupExterno(
  nome: string,
  gzip: Buffer,
  fetchFn: typeof fetch = fetch,
  env: Record<string, string | undefined> = process.env,
): Promise<{ ok: boolean; configurado: boolean; bytes?: number }> {
  if (!backupExternoConfigurado(env)) return { ok: false, configurado: false };
  const cifrado = cifrarBackup(gzip, env);
  if (!cifrado) return { ok: false, configurado: false };
  const pedido = assinarPutS3({
    endpoint: env.BACKUP_S3_ENDPOINT!,
    bucket: env.BACKUP_S3_BUCKET!,
    key: `polenca/${nome}.enc`,
    body: cifrado,
    accessKeyId: env.BACKUP_S3_ACCESS_KEY_ID!,
    secretAccessKey: env.BACKUP_S3_SECRET_ACCESS_KEY!,
    region: env.BACKUP_S3_REGION?.trim() || "auto",
  });
  try {
    const resposta = await fetchFn(pedido.url, {
      method: "PUT",
      headers: pedido.headers,
      body: new Uint8Array(cifrado),
      signal: AbortSignal.timeout(30_000),
    });
    return { ok: resposta.ok, configurado: true, bytes: cifrado.length };
  } catch {
    return { ok: false, configurado: true };
  }
}
