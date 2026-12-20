/**
 * Live gossip: sends a voice note or typed text to the kkb-gossip-live Lambda function URL
 * (Amazon Transcribe → Amazon Bedrock) and returns the transcript and proposed rules.
 * Enabled when VITE_GOSSIP_LIVE_URL is set at build time; otherwise the app uses the mocks.
 */
export const GOSSIP_LIVE_URL = ((import.meta.env.VITE_GOSSIP_LIVE_URL as string | undefined) ?? "").trim();

export interface LiveRule {
  type: string;
  strength: "hard" | "soft";
  guestIds: string[];
  featureType?: string;
  reasonText: string;
  reasonTextEn: string;
  quote: string;
  confidence: number;
}

export interface LiveResult {
  transcript: string;
  transcriptLatin: string;
  languageCode: string | null;
  rules: LiveRule[];
  unknownNames: string[];
  modelId: string;
  timings: { transcribeMs?: number; bedrockMs?: number };
}

export interface LiveGuest { id: string; name: string; aliases?: string[]; relation?: string | null }

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

export async function runLiveGossip(input: { text?: string; blob?: Blob; mimeType?: string }, guests: LiveGuest[]): Promise<LiveResult> {
  const body: Record<string, unknown> = {
    guests: guests.map((g) => ({ id: g.id, name: g.name, aliases: g.aliases ?? [], relation: g.relation ?? "" })),
  };
  if (input.blob) {
    body.audioBase64 = await blobToBase64(input.blob);
    body.mimeType = input.mimeType ?? input.blob.type;
  } else {
    body.text = input.text ?? "";
  }
  const res = await fetch(GOSSIP_LIVE_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error((data as { error?: string }).error ?? `HTTP ${res.status}`) as Error & { transcript?: string };
    err.transcript = (data as { transcript?: string }).transcript;
    throw err;
  }
  return data as LiveResult;
}
