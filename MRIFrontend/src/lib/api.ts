import { supabase } from "@/lib/supabase";
import type { AnalysisResult, ModelInfo } from "@/lib/types";

const API_URL_KEY = "neuroscan.apiUrl";
const DEFAULT_MODEL_KEY = "neuroscan.defaultModel";

function readLocal(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: string | null) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* storage unavailable: setting just won't persist */
  }
}

export const ENV_API_URL = (import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:8000";

export function getApiUrl() {
  return (readLocal(API_URL_KEY) || ENV_API_URL).replace(/\/+$/, "");
}

export function setApiUrl(url: string) {
  writeLocal(API_URL_KEY, url.trim() && url.trim() !== ENV_API_URL ? url.trim() : null);
}

export function getPreferredModel() {
  return readLocal(DEFAULT_MODEL_KEY);
}

export function setPreferredModel(id: string) {
  writeLocal(DEFAULT_MODEL_KEY, id);
}

async function errorMessage(res: Response) {
  try {
    const body = await res.json();
    return typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail ?? body);
  } catch {
    return `${res.status} ${res.statusText}`;
  }
}

export async function fetchModels(): Promise<ModelInfo[]> {
  const res = await fetch(`${getApiUrl()}/models`);
  if (!res.ok) throw new Error(await errorMessage(res));
  return res.json();
}

export async function checkHealth(url = getApiUrl()): Promise<{ status: string; models: string[] }> {
  const res = await fetch(`${url.replace(/\/+$/, "")}/health`);
  if (!res.ok) throw new Error(await errorMessage(res));
  return res.json();
}

export async function analyzeScan(file: Blob, fileName: string, modelId?: string): Promise<AnalysisResult> {
  const fd = new FormData();
  fd.append("file", file, fileName);
  if (modelId) fd.append("model_id", modelId);

  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;

  let res: Response;
  try {
    res = await fetch(`${getApiUrl()}/predict`, {
      method: "POST",
      body: fd,
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
  } catch {
    throw new Error(`Cannot reach the AI server at ${getApiUrl()}. Is the backend running?`);
  }
  if (!res.ok) throw new Error(await errorMessage(res));
  return res.json();
}

/** Turn a data URL returned by the API into a Blob for uploading to storage. */
export async function dataUrlToBlob(dataUrl: string) {
  return (await fetch(dataUrl)).blob();
}
