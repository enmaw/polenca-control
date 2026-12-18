"use client";

// token nenhum passa por aqui

import { authApi, type AuthResult } from "./auth-client";
import {
  creationOptionsFromJson, credentialToJson, mensagemPasskey,
  requestOptionsFromJson, type PasskeyInfo,
} from "./passkey";

export function passkeySupported(): boolean {
  return typeof window !== "undefined" &&
    window.isSecureContext &&
    "PublicKeyCredential" in window &&
    typeof navigator.credentials?.create === "function" &&
    typeof navigator.credentials?.get === "function";
}

type ParseJson = {
  parseCreationOptionsFromJSON?: (o: unknown) => PublicKeyCredentialCreationOptions;
  parseRequestOptionsFromJSON?: (o: unknown) => PublicKeyCredentialRequestOptions;
};

function creationOptions(options: Record<string, unknown>) {
  const native = (window.PublicKeyCredential as unknown as ParseJson)
    .parseCreationOptionsFromJSON;
  return native ? native(options) : creationOptionsFromJson(options);
}

function requestOptions(options: Record<string, unknown>) {
  const native = (window.PublicKeyCredential as unknown as ParseJson)
    .parseRequestOptionsFromJSON;
  return native ? native(options) : requestOptionsFromJson(options);
}

export interface PasskeyResult {
  ok: boolean;
  error: string | null;
  passkey?: PasskeyInfo;
  passkeys?: PasskeyInfo[];
}

const falha = (
  result: AuthResult | { error?: string },
  contexto: "entrar" | "criar" | "remover" | "listar",
): PasskeyResult => ({ ok: false, error: mensagemPasskey(result.error, contexto) });

export async function entrarComPasskey(opts: {
  captchaToken?: string;
  unlock?: boolean;
} = {}): Promise<PasskeyResult> {
  if (!passkeySupported()) {
    return { ok: false, error: "Este navegador não suporta passkey. Entre com a senha." };
  }
  try {
    const inicio = await authApi("passkey-login-options", {
      captchaToken: opts.captchaToken,
    });
    if (inicio.error || !inicio.challengeId || !inicio.options) {
      return falha(inicio, "entrar");
    }
    const credential = await navigator.credentials.get({
      publicKey: requestOptions(inicio.options),
    });
    if (!(credential instanceof PublicKeyCredential)) {
      return falha({ error: "NotAllowedError" }, "entrar");
    }
    const fim = await authApi("passkey-login-verify", {
      challengeId: inicio.challengeId,
      credential: credentialToJson(credential, "get"),
      unlock: Boolean(opts.unlock),
    });
    if (fim.error || !fim.user) return falha(fim, "entrar");
    return { ok: true, error: null };
  } catch (e) {
    return {
      ok: false,
      error: mensagemPasskey(e instanceof Error ? e.name : "", "entrar"),
    };
  }
}

export async function criarPasskey(opts: {
  currentPassword: string;
  captchaToken?: string;
}): Promise<PasskeyResult> {
  if (!passkeySupported()) {
    return { ok: false, error: "Este navegador não suporta passkey." };
  }
  try {
    const inicio = await authApi("passkey-register-options", {
      currentPassword: opts.currentPassword,
      captchaToken: opts.captchaToken,
    });
    if (inicio.error || !inicio.challengeId || !inicio.options) {
      return falha(inicio, "criar");
    }
    const credential = await navigator.credentials.create({
      publicKey: creationOptions(inicio.options),
    });
    if (!(credential instanceof PublicKeyCredential)) {
      return falha({ error: "NotAllowedError" }, "criar");
    }
    const fim = await authApi("passkey-register-verify", {
      challengeId: inicio.challengeId,
      credential: credentialToJson(credential, "create"),
    });
    if (fim.error) return falha(fim, "criar");
    return { ok: true, error: null, passkey: fim.passkey };
  } catch (e) {
    return {
      ok: false,
      error: mensagemPasskey(e instanceof Error ? e.name : "", "criar"),
    };
  }
}

export async function listarPasskeys(): Promise<PasskeyResult> {
  try {
    const result = await authApi("passkey-list");
    if (result.error) return falha(result, "listar");
    return { ok: true, error: null, passkeys: result.passkeys ?? [] };
  } catch {
    return falha({}, "listar");
  }
}

export async function removerPasskey(opts: {
  passkeyId: string;
  currentPassword: string;
  captchaToken?: string;
}): Promise<PasskeyResult> {
  try {
    const result = await authApi("passkey-delete", { ...opts });
    if (result.error) return falha(result, "remover");
    return { ok: true, error: null };
  } catch {
    return falha({}, "remover");
  }
}
