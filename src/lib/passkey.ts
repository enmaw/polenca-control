
export interface PasskeyInfo {
  id: string;
  friendly_name: string | null;
  created_at: string | null;
  last_used_at: string | null;
}

const B64URL = /^[A-Za-z0-9_-]+$/;

export function base64UrlToBuffer(value: string): ArrayBuffer {
  if (!B64URL.test(value)) throw new Error("base64url inválido");
  const padded = value.replace(/-/g, "+").replace(/_/g, "/")
    .padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = typeof atob === "function"
    ? atob(padded)
    : Buffer.from(padded, "base64").toString("binary");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

export function bufferToBase64Url(buffer: ArrayBuffer | ArrayBufferView): string {
  const bytes = ArrayBuffer.isView(buffer)
    ? new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)
    : new Uint8Array(buffer);
  if (typeof Buffer !== "undefined" && typeof window === "undefined") {
    return Buffer.from(bytes).toString("base64url");
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

type Json = Record<string, unknown>;

const isRecord = (v: unknown): v is Json =>
  Boolean(v) && typeof v === "object" && !Array.isArray(v);

export function creationOptionsFromJson(options: unknown): PublicKeyCredentialCreationOptions {
  if (!isRecord(options) || typeof options.challenge !== "string" || !isRecord(options.user)) {
    throw new Error("opções de passkey inválidas");
  }
  const user = options.user;
  if (typeof user.id !== "string") throw new Error("opções de passkey inválidas");
  const exclude = Array.isArray(options.excludeCredentials)
    ? options.excludeCredentials.map((cred) => {
        if (!isRecord(cred) || typeof cred.id !== "string") {
          throw new Error("opções de passkey inválidas");
        }
        return { ...cred, id: base64UrlToBuffer(cred.id), type: "public-key" as const };
      })
    : undefined;
  return {
    ...options,
    challenge: base64UrlToBuffer(options.challenge),
    user: { ...user, id: base64UrlToBuffer(user.id) },
    ...(exclude ? { excludeCredentials: exclude } : {}),
  } as unknown as PublicKeyCredentialCreationOptions;
}

export function requestOptionsFromJson(options: unknown): PublicKeyCredentialRequestOptions {
  if (!isRecord(options) || typeof options.challenge !== "string") {
    throw new Error("opções de passkey inválidas");
  }
  const allow = Array.isArray(options.allowCredentials)
    ? options.allowCredentials.map((cred) => {
        if (!isRecord(cred) || typeof cred.id !== "string") {
          throw new Error("opções de passkey inválidas");
        }
        return { ...cred, id: base64UrlToBuffer(cred.id), type: "public-key" as const };
      })
    : undefined;
  return {
    ...options,
    challenge: base64UrlToBuffer(options.challenge),
    ...(allow ? { allowCredentials: allow } : {}),
  } as unknown as PublicKeyCredentialRequestOptions;
}

export function credentialToJson(
  credential: PublicKeyCredential,
  kind: "create" | "get",
): Json {
  const comToJson = credential as PublicKeyCredential & { toJSON?: () => Json };
  if (typeof comToJson.toJSON === "function") return comToJson.toJSON();
  const base: Json = {
    id: credential.id,
    rawId: credential.id,
    type: "public-key",
    clientExtensionResults: credential.getClientExtensionResults(),
  };
  if (credential.authenticatorAttachment) {
    base.authenticatorAttachment = credential.authenticatorAttachment;
  }
  if (kind === "create") {
    const response = credential.response as AuthenticatorAttestationResponse & {
      getTransports?: () => string[];
      getPublicKeyAlgorithm?: () => number;
      getPublicKey?: () => ArrayBuffer | null;
    };
    const json: Json = {
      attestationObject: bufferToBase64Url(response.attestationObject),
      clientDataJSON: bufferToBase64Url(response.clientDataJSON),
    };
    const transports = response.getTransports?.();
    if (transports?.length) json.transports = transports;
    const algorithm = response.getPublicKeyAlgorithm?.();
    if (typeof algorithm === "number") json.publicKeyAlgorithm = algorithm;
    const publicKey = response.getPublicKey?.();
    if (publicKey) json.publicKey = bufferToBase64Url(publicKey);
    return { ...base, response: json };
  }
  const response = credential.response as AuthenticatorAssertionResponse;
  return {
    ...base,
    response: {
      authenticatorData: bufferToBase64Url(response.authenticatorData),
      clientDataJSON: bufferToBase64Url(response.clientDataJSON),
      signature: bufferToBase64Url(response.signature),
      ...(response.userHandle
        ? { userHandle: bufferToBase64Url(response.userHandle) }
        : {}),
    },
  };
}

const textoB64 = (v: unknown, max: number): v is string =>
  typeof v === "string" && v.length > 0 && v.length <= max && B64URL.test(v);

export function validChallengeId(v: unknown): v is string {
  return typeof v === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(v);
}

export function validPasskeyId(v: unknown): v is string {
  return typeof v === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}

export function cleanCredential(input: unknown, kind: "create" | "get"): Json | null {
  if (!isRecord(input) || input.type !== "public-key") return null;
  if (!textoB64(input.id, 2048) || !textoB64(input.rawId, 2048)) return null;
  if (!isRecord(input.response)) return null;
  const r = input.response;
  if (!textoB64(r.clientDataJSON, 8192)) return null;

  const extensions = isRecord(input.clientExtensionResults)
    ? input.clientExtensionResults
    : {};
  if (JSON.stringify(extensions).length > 4096) return null;

  const base: Json = {
    id: input.id,
    rawId: input.rawId,
    type: "public-key",
    clientExtensionResults: extensions,
  };
  if (input.authenticatorAttachment === "platform" ||
      input.authenticatorAttachment === "cross-platform") {
    base.authenticatorAttachment = input.authenticatorAttachment;
  }

  if (kind === "create") {
    if (!textoB64(r.attestationObject, 32768)) return null;
    const response: Json = {
      attestationObject: r.attestationObject,
      clientDataJSON: r.clientDataJSON,
    };
    if (Array.isArray(r.transports) && r.transports.length <= 8 &&
        r.transports.every((t) => typeof t === "string" && /^[a-z-]{1,32}$/.test(t))) {
      response.transports = r.transports;
    }
    if (typeof r.publicKeyAlgorithm === "number" &&
        Number.isInteger(r.publicKeyAlgorithm)) {
      response.publicKeyAlgorithm = r.publicKeyAlgorithm;
    }
    if (textoB64(r.publicKey, 8192)) response.publicKey = r.publicKey;
    return { ...base, response };
  }

  if (!textoB64(r.authenticatorData, 8192) || !textoB64(r.signature, 8192)) {
    return null;
  }
  const response: Json = {
    authenticatorData: r.authenticatorData,
    clientDataJSON: r.clientDataJSON,
    signature: r.signature,
  };
  if (textoB64(r.userHandle, 2048)) response.userHandle = r.userHandle;
  return { ...base, response };
}

export function cleanPasskeyInfo(input: unknown): PasskeyInfo | null {
  if (!isRecord(input) || !validPasskeyId(input.id)) return null;
  const texto = (v: unknown) => (typeof v === "string" && v.length <= 200 ? v : null);
  return {
    id: input.id,
    friendly_name: texto(input.friendly_name),
    created_at: texto(input.created_at),
    last_used_at: texto(input.last_used_at),
  };
}

// códigos do Supabase que podem voltar pro navegador sem enumerar conta
const CODIGOS_OK = new Set([
  "passkey_disabled",
  "too_many_passkeys",
  "webauthn_credential_exists",
  "webauthn_credential_not_found",
  "webauthn_challenge_not_found",
  "webauthn_challenge_expired",
  "webauthn_verification_failed",
]);

export function passkeyErrorCode(error: unknown): string | null {
  if (!isRecord(error)) return null;
  const code = typeof error.code === "string" ? error.code : "";
  if (CODIGOS_OK.has(code)) return code;
  const message = typeof error.message === "string" ? error.message : "";
  for (const known of CODIGOS_OK) if (message.includes(known)) return known;
  if (/captcha/i.test(message)) return "captcha";
  if (error.status === 429) return "rate_limit";
  return null;
}

export function mensagemPasskey(
  erro: string | null | undefined,
  contexto: "entrar" | "criar" | "remover" | "listar",
): string {
  const m = (erro ?? "").toLowerCase();
  if (m.includes("passkey_disabled")) {
    return "A passkey ainda não foi ligada no servidor. Entre com a senha por enquanto.";
  }
  if (m.includes("notallowederror") || m.includes("aborterror") ||
      m.includes("cancel")) {
    return contexto === "entrar"
      ? "Passkey cancelada ou nenhuma passkey neste aparelho. Você pode entrar com a senha."
      : "Passkey cancelada. Nada foi alterado.";
  }
  if (m.includes("invalidstateerror") || m.includes("webauthn_credential_exists")) {
    return "Este aparelho já tem uma passkey pra esta conta.";
  }
  if (m.includes("too_many_passkeys")) {
    return "Você já tem passkeys demais nesta conta. Remova uma antes de criar outra.";
  }
  if (m.includes("webauthn_credential_not_found")) {
    return "Essa passkey não é reconhecida aqui. Entre com a senha e crie uma em Ajustes, na Conta.";
  }
  if (m.includes("webauthn_challenge_expired") ||
      m.includes("webauthn_challenge_not_found")) {
    return "Demorou demais e o pedido venceu. Tente de novo.";
  }
  if (m.includes("invalid login credentials")) {
    return "Senha atual não confere.";
  }
  if (m.includes("rate limit") || m.includes("rate_limit")) {
    return "Muitos pedidos seguidos. Espere um pouco e tente de novo.";
  }
  if (m.includes("captcha")) {
    return "Complete a verificação anti-robô pra continuar.";
  }
  if (m.includes("network") || m.includes("failed to fetch")) {
    return "Sem conexão agora. Confira a internet e tente de novo.";
  }
  switch (contexto) {
    case "entrar":
      return "Não deu pra entrar com passkey agora. Você pode entrar com a senha.";
    case "criar":
      return "Não deu pra criar a passkey agora. Tente de novo.";
    case "remover":
      return "Não deu pra remover a passkey agora. Tente de novo.";
    default:
      return "Não deu pra ler suas passkeys agora.";
  }
}
