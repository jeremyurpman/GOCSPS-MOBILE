import express from "express";
import path from "path";
import fs from "fs";
import { execFile } from "child_process";
import { promisify } from "util";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import dotenv from "dotenv";

const execFileRawAsync = promisify(execFile);
const execFileAsync = (cmd: string, args: string[], opts: Record<string, any> = {}) =>
  execFileRawAsync(cmd, args, { maxBuffer: 20 * 1024 * 1024, ...opts });

dotenv.config();

const app = express();
const PORT = 3000;

// Increase body parser payload limit for video and media base64 handling
app.use(express.json({ limit: "100mb" }));
app.use(express.urlencoded({ limit: "100mb", extended: true }));

const UPLOADS_DIR = path.join(process.cwd(), "uploads");
if (!fs.existsSync(UPLOADS_DIR)) {
  try {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  } catch (err) {
    console.warn("Could not create uploads directory:", err);
  }
}

class ApiKeyManager {
  private keys: string[] = [];
  private currentIndex = 0;

  public reloadKeys(customHeaderKey?: string) {
    const envKeys = (process.env.GEMINI_API_KEY || "").split(",").map((k) => k.trim()).filter(Boolean);
    const customKeys = (customHeaderKey || "").split(",").map((k) => k.trim()).filter(Boolean);
    const combined = [...customKeys, ...envKeys];
    this.keys = Array.from(new Set(combined));
    if (this.keys.length === 0) {
      this.keys = ["AIzaSyDummyKeyForFallback"];
    }
  }

  public getCurrentKey(customHeaderKey?: string): string {
    this.reloadKeys(customHeaderKey);
    if (this.currentIndex >= this.keys.length) {
      this.currentIndex = 0;
    }
    return this.keys[this.currentIndex];
  }

  public rotateKey(customHeaderKey?: string): string {
    this.reloadKeys(customHeaderKey);
    if (this.keys.length > 1) {
      this.currentIndex = (this.currentIndex + 1) % this.keys.length;
      console.warn(`[ApiKeyManager] Quota exceeded (429). Rotating to key index ${this.currentIndex} of ${this.keys.length}`);
    }
    return this.keys[this.currentIndex];
  }
}

const apiKeyManager = new ApiKeyManager();

// Initialize Google GenAI client lazy/safely with key rotation support
const getGenAI = (customKeyHeader?: string) => {
  const apiKey = apiKeyManager.getCurrentKey(customKeyHeader);
  if (!apiKey || apiKey === "AIzaSyDummyKeyForFallback") {
    throw new Error("GEMINI_API_KEY environment variable is not configured and no custom key provided.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
};

interface ExtractedFramePart {
  timestampSeconds: number;
  timestamp: string;
  base64: string;
  mimeType: string;
}

function formatSecToMMSS(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

function parseModelJsonResponse(rawText?: string): any {
  let cleaned = (rawText || "{}").trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/```$/i, "").trim();
  }
  return JSON.parse(cleaned);
}

function isTransientGeminiError(err: any): boolean {
  const msg = String(err?.message || err || "").toLowerCase();
  const code = Number(err?.status || err?.code || 0);
  return (
    code === 429 ||
    code === 500 ||
    code === 502 ||
    code === 503 ||
    code === 504 ||
    msg.includes("503") ||
    msg.includes("429") ||
    msg.includes("500") ||
    msg.includes("502") ||
    msg.includes("504") ||
    msg.includes("unavailable") ||
    msg.includes("high demand") ||
    msg.includes("resource_exhausted") ||
    msg.includes("overloaded") ||
    msg.includes("timeout") ||
    msg.includes("econnreset") ||
    msg.includes("fetch failed")
  );
}

async function generateContentWithRetry(
  params: {
    model: string;
    contents: any;
    config: any;
    customKeyHeader?: string;
  },
  onRetryProgress?: (msg: string) => void
) {
  const delays = [1000, 2000, 4000];
  let lastErr: any = null;

  for (let attempt = 0; attempt <= delays.length; attempt++) {
    const currentAi = getGenAI(params.customKeyHeader);
    try {
      return await currentAi.models.generateContent({
        model: params.model,
        contents: params.contents,
        config: params.config,
      });
    } catch (err: any) {
      lastErr = err;
      const code = Number(err?.status || err?.code || 0);
      const msg = String(err?.message || err || "").toLowerCase();
      const isQuota429 = code === 429 || msg.includes("429") || msg.includes("quota") || msg.includes("resource_exhausted");

      if (isQuota429) {
        onRetryProgress?.(`Free tier quota reached for Gemini 4 Hydrogen; switching to Gemini Flash fallback model...`);
        break;
      }

      if (!isTransientGeminiError(err) || attempt === delays.length) {
        break;
      }
      const waitMs = delays[attempt] + Math.floor(Math.random() * 500);
      onRetryProgress?.(
        `Model busy (${params.model}); retrying (${attempt + 1}/${delays.length})...`
      );
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }

  // Fallback to gemini-2.5-flash, gemini-3.1-flash-lite, or gemini-2.0-flash
  const fallbackModels = ["gemini-2.5-flash", "gemini-3.1-flash-lite", "gemini-2.0-flash"];
  for (const fallbackModel of fallbackModels) {
    try {
      onRetryProgress?.(`Completing safety analysis via ${fallbackModel}...`);
      const currentAi = getGenAI(params.customKeyHeader);
      const fallbackConfig = { ...params.config };
      delete fallbackConfig.thinkingConfig;
      return await currentAi.models.generateContent({
        model: fallbackModel,
        contents: params.contents,
        config: fallbackConfig,
      });
    } catch (fallbackErr: any) {
      lastErr = fallbackErr;
    }
  }

  throw lastErr;
}

async function extractEvenVideoFramesServer(
  videoFilePath: string,
  maxFrames = 22
): Promise<{ frames: ExtractedFramePart[]; durationSeconds?: number }> {
  let duration = 0;
  try {
    const { stdout } = await execFileAsync("ffprobe", [
      "-v",
      "quiet",
      "-print_format",
      "json",
      "-show_format",
      videoFilePath,
    ]);
    const probe = JSON.parse(stdout || "{}");
    const parsedDur = parseFloat(probe.format?.duration || "0");
    if (!isNaN(parsedDur) && parsedDur > 0) {
      duration = parsedDur;
    }
  } catch (e) {}

  const count = duration > 1 ? Math.min(maxFrames, Math.max(4, Math.ceil(duration / 2.5))) : 1;
  const timestamps: number[] = [];

  if (duration <= 0.5) {
    timestamps.push(0);
  } else {
    const startSec = Math.min(0.3, duration * 0.04);
    const endSec = Math.max(startSec, duration - 0.15);
    for (let i = 0; i < count; i++) {
      const ratio = count === 1 ? 0 : i / (count - 1);
      timestamps.push(Number((startSec + ratio * (endSec - startSec)).toFixed(2)));
    }
  }

  const frames: ExtractedFramePart[] = [];
  const batchId = Date.now();

  for (let i = 0; i < timestamps.length; i++) {
    const ts = timestamps[i];
    const tmpFramePath = path.join(UPLOADS_DIR, `tmp_scan_${batchId}_${i}.jpg`);
    try {
      await execFileAsync("ffmpeg", [
        "-y",
        "-ss",
        ts.toFixed(2),
        "-i",
        videoFilePath,
        "-vframes",
        "1",
        "-q:v",
        "4",
        "-vf",
        "scale='if(gt(iw,ih),min(800,trunc(iw/2)*2),-2)':'if(gt(iw,ih),-2,min(800,trunc(ih/2)*2))'",
        tmpFramePath,
      ]);
      if (fs.existsSync(tmpFramePath) && fs.statSync(tmpFramePath).size > 0) {
        frames.push({
          timestampSeconds: ts,
          timestamp: formatSecToMMSS(ts),
          base64: fs.readFileSync(tmpFramePath).toString("base64"),
          mimeType: "image/jpeg",
        });
      }
    } catch (frameErr) {
      console.warn(`Could not sample frame at ${ts}s:`, frameErr);
    } finally {
      if (fs.existsSync(tmpFramePath)) {
        try {
          fs.unlinkSync(tmpFramePath);
        } catch (e) {}
      }
    }
  }

  return {
    frames,
    durationSeconds: duration > 0 ? Number(duration.toFixed(2)) : undefined,
  };
}

// Healthcheck route
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", app: "GoCSPS Mobile Server" });
});

const ARGUS_BASE_URL = "https://yt0b15a4m54hmm-5000.proxy.runpod.net";
const ARGUS_BEARER_TOKEN = "argus_live_c4e3d92757ba99ed44e933e372be70ca6533204bc9c2db14";

async function submitMediaToArgus(
  body: Record<string, any>,
  onProgress?: (stage: string, message: string) => void
): Promise<string> {
  const {
    imageBase64,
    mimeType,
    customPrompt,
    siteContext,
    selectedStandards,
    selectedFoodStandards,
    sampledFrames,
  } = body || {};

  onProgress?.("submitting", "Preparing media for Argus AI inspection engine...");

  let mediaBuffer: Buffer | null = null;
  let fileName = "audit_media.jpg";
  let fileMime = mimeType || "image/jpeg";

  if (Array.isArray(sampledFrames) && sampledFrames.length > 0) {
    const firstFrame = sampledFrames[0];
    const cleanBase64 = String(firstFrame.imageBase64 || "").replace(/^data:[^;]+;base64,/, "");
    mediaBuffer = Buffer.from(cleanBase64, "base64");
    fileMime = firstFrame.mimeType || "image/jpeg";
    fileName = "sampled_frame.jpg";
  } else if (typeof imageBase64 === "string" && imageBase64.startsWith("/api/media/")) {
    const mediaFileName = path.basename(imageBase64.split("?")[0]);
    const mediaFilePath = path.join(UPLOADS_DIR, mediaFileName);
    if (fs.existsSync(mediaFilePath)) {
      mediaBuffer = fs.readFileSync(mediaFilePath);
      fileName = mediaFileName;
      const lowerName = mediaFileName.toLowerCase();
      fileMime =
        mimeType ||
        (lowerName.endsWith(".mp4")
          ? "video/mp4"
          : lowerName.endsWith(".mov")
          ? "video/quicktime"
          : lowerName.endsWith(".webm")
          ? "video/webm"
          : lowerName.endsWith(".png")
          ? "image/png"
          : "image/jpeg");
    }
  } else if (typeof imageBase64 === "string" && (imageBase64.startsWith("http://") || imageBase64.startsWith("https://"))) {
    try {
      const remoteResp = await fetch(imageBase64, { signal: AbortSignal.timeout(60000) });
      if (remoteResp.ok) {
        mediaBuffer = Buffer.from(await remoteResp.arrayBuffer());
        fileName = path.basename(imageBase64.split("?")[0]) || "remote_media.jpg";
        fileMime = remoteResp.headers.get("content-type") || mimeType || "image/jpeg";
      }
    } catch (e) {
      console.warn("Failed to fetch remote media for Argus analysis:", e);
    }
  } else if (typeof imageBase64 === "string" && imageBase64.startsWith("/")) {
    const cleanRel = imageBase64.split("?")[0].replace(/^\/+/, "");
    const candidatePublic = path.join(process.cwd(), "public", cleanRel);
    const candidateRoot = path.join(process.cwd(), cleanRel);
    const localPath = fs.existsSync(candidatePublic) ? candidatePublic : fs.existsSync(candidateRoot) ? candidateRoot : "";
    if (localPath && fs.existsSync(localPath)) {
      mediaBuffer = fs.readFileSync(localPath);
      fileName = path.basename(localPath);
      fileMime = mimeType || "image/jpeg";
    }
  } else if (typeof imageBase64 === "string" && imageBase64.length > 0 && !imageBase64.startsWith("blob:")) {
    const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, "");
    mediaBuffer = Buffer.from(cleanBase64, "base64");
    fileName = imageBase64.startsWith("data:video/") ? "upload_video.mp4" : "upload_image.jpg";
    fileMime = mimeType || (imageBase64.startsWith("data:video/") ? "video/mp4" : "image/jpeg");
  }

  if (mediaBuffer && (fileMime === "image/gif" || fileName.match(/\.gif$/i))) {
    const tempGifPath = path.join(UPLOADS_DIR, `temp_gif_${Date.now()}.gif`);
    const tempFramePath = path.join(UPLOADS_DIR, `temp_frame_${Date.now()}.jpg`);
    try {
      fs.writeFileSync(tempGifPath, mediaBuffer);
      await execFileAsync("ffmpeg", [
        "-y",
        "-i",
        tempGifPath,
        "-vframes",
        "1",
        "-q:v",
        "2",
        tempFramePath,
      ]);
      if (fs.existsSync(tempFramePath) && fs.statSync(tempFramePath).size > 0) {
        mediaBuffer = fs.readFileSync(tempFramePath);
        fileName = "audit_media.jpg";
        fileMime = "image/jpeg";
      }
    } catch (gifErr) {
      console.warn("GIF to JPEG conversion failed:", gifErr);
    } finally {
      try { if (fs.existsSync(tempGifPath)) fs.unlinkSync(tempGifPath); } catch (e) {}
      try { if (fs.existsSync(tempFramePath)) fs.unlinkSync(tempFramePath); } catch (e) {}
    }
  } else if (mediaBuffer && (fileMime.startsWith("video/") || fileName.match(/\.(mp4|mov|m4v|webm|3gp|3g2|mkv|avi|ogv|ts|mts|wmv|flv)$/i))) {
    // Send the full video (never a single frame) so Argus analyzes the entire timeline and returns all hazards.
    // Only transcode if the video is not already universal H.264 yuv420p MP4.
    const tempInputPath = path.join(UPLOADS_DIR, `temp_in_${Date.now()}${path.extname(fileName) || ".mp4"}`);
    const tempOutputPath = path.join(UPLOADS_DIR, `temp_out_${Date.now()}.mp4`);
    try {
      fs.writeFileSync(tempInputPath, mediaBuffer);
      let alreadyUniversalMp4 = false;
      try {
        const { stdout } = await execFileAsync("ffprobe", [
          "-v",
          "quiet",
          "-print_format",
          "json",
          "-show_streams",
          tempInputPath,
        ]);
        const probe = JSON.parse(stdout || "{}");
        const videoStream = Array.isArray(probe.streams)
          ? probe.streams.find((s: any) => s.codec_type === "video")
          : null;
        const codec = (videoStream?.codec_name || "").toLowerCase();
        const pixFmt = (videoStream?.pix_fmt || "").toLowerCase();
        alreadyUniversalMp4 =
          fileName.toLowerCase().endsWith(".mp4") &&
          codec === "h264" &&
          pixFmt === "yuv420p";
      } catch (probeErr) {
        console.warn("ffprobe check failed, normalizing video to H.264 MP4:", probeErr);
      }

      if (alreadyUniversalMp4) {
        fileName = fileName.toLowerCase().endsWith(".mp4") ? fileName : "audit_video.mp4";
        fileMime = "video/mp4";
      } else {
        onProgress?.("preparing", "Normalizing full video stream for Argus AI...");
        await execFileAsync("ffmpeg", [
          "-y",
          "-i",
          tempInputPath,
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "23",
          "-pix_fmt",
          "yuv420p",
          "-movflags",
          "+faststart",
          "-an",
          tempOutputPath,
        ]);
        if (fs.existsSync(tempOutputPath) && fs.statSync(tempOutputPath).size > 0) {
          mediaBuffer = fs.readFileSync(tempOutputPath);
          fileName = "audit_video.mp4";
          fileMime = "video/mp4";
        }
      }
    } catch (transcodeErr) {
      console.warn("Video normalization failed, sending original video bytes:", transcodeErr);
      if (!fileName.toLowerCase().endsWith(".mp4")) {
        fileName = `${path.basename(fileName, path.extname(fileName)) || "audit_video"}.mp4`;
      }
      fileMime = "video/mp4";
    } finally {
      try { if (fs.existsSync(tempInputPath)) fs.unlinkSync(tempInputPath); } catch (e) {}
      try { if (fs.existsSync(tempOutputPath)) fs.unlinkSync(tempOutputPath); } catch (e) {}
    }
  }

  if (!mediaBuffer || mediaBuffer.length === 0) {
    throw new Error("Could not load media file for Argus analysis. Please wait for upload to complete or re-upload the file.");
  }

  const promptText = [
    siteContext ? `Environment: ${siteContext}` : "",
    Array.isArray(selectedStandards) && selectedStandards.length > 0 ? `Standards: ${selectedStandards.join(", ")}` : "",
    Array.isArray(selectedFoodStandards) && selectedFoodStandards.length > 0 ? `Food Standards: ${selectedFoodStandards.join(", ")}` : "",
    customPrompt ? `Notes: ${customPrompt}` : "",
  ].filter(Boolean).join(" | ");

  const form = new FormData();
  form.append("image", new Blob([new Uint8Array(mediaBuffer)], { type: fileMime }), fileName);
  if (promptText) {
    form.append("prompt", promptText);
  }

  onProgress?.("submitting", "Submitting media to Argus AI inspection engine...");

  let submitResp: Response;
  try {
    submitResp = await fetch(`${ARGUS_BASE_URL}/api/v1/audit/image`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${ARGUS_BEARER_TOKEN}`,
        "Accept": "application/json",
      },
      body: form,
      signal: AbortSignal.timeout(300000),
    });
  } catch (netErr: any) {
    console.warn("Argus AI submit network error:", netErr?.message || netErr);
    throw new Error("Argus AI is offline or unreachable. Please verify your Runpod instance is running and the proxy URL is correct.");
  }

  if (!submitResp.ok) {
    if (submitResp.status === 401 || submitResp.status === 403) {
      throw new Error("Argus AI authentication failed: Invalid or incorrect API Key / Bearer Token.");
    }
    const errBody = await submitResp.text().catch(() => "");
    throw new Error(`Argus AI returned error (${submitResp.status}): ${errBody || "Argus AI currently offline give 5 minutes then try again"}`);
  }

  const submitJson: any = await submitResp.json();
  const jobId = submitJson.job_id;
  if (!jobId) {
    throw new Error("Argus AI did not return a valid job_id.");
  }
  return jobId;
}

async function fetchArgusJobResult(jobId: string): Promise<any> {
  let resultResp: Response | null = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    resultResp = await fetch(`${ARGUS_BASE_URL}/api/v1/audit/jobs/${encodeURIComponent(jobId)}/result`, {
      headers: { "Authorization": `Bearer ${ARGUS_BEARER_TOKEN}` },
      signal: AbortSignal.timeout(60000),
    });
    if (resultResp.ok) break;
    if (resultResp.status === 401 || resultResp.status === 403) {
      throw new Error(`Argus AI authentication failed (${resultResp.status}).`);
    }
    if (attempt < 3) {
      await new Promise((r) => setTimeout(r, 1500));
    }
  }

  if (!resultResp || !resultResp.ok) {
    throw new Error(`Failed to fetch Argus result: ${resultResp?.status || "unknown"}`);
  }

  const resultJson: any = await resultResp.json();
  const analysisData = resultJson.result || resultJson.data || resultJson;

  // Localize Argus-authenticated frame URLs onto /api/media/ without altering any hazard entries or counts
  if (analysisData && Array.isArray(analysisData.detectedHazards)) {
    await Promise.all(
      analysisData.detectedHazards.map(async (hazard: any) => {
        if (hazard?.frameImageUrl && typeof hazard.frameImageUrl === "string") {
          try {
            const frameFilename = path.basename(hazard.frameImageUrl.split("?")[0]) || `argus_${jobId}_frame.jpg`;
            const localName = `argus_${jobId}_${frameFilename}`;
            const localPath = path.join(UPLOADS_DIR, localName);
            if (fs.existsSync(localPath) && fs.statSync(localPath).size > 0) {
              hazard.frameImageUrl = `/api/media/${localName}`;
              return;
            }
            const frameUrl = hazard.frameImageUrl.startsWith("http")
              ? hazard.frameImageUrl
              : `${ARGUS_BASE_URL}${hazard.frameImageUrl}`;
            const frameResp = await fetch(frameUrl, {
              headers: { "Authorization": `Bearer ${ARGUS_BEARER_TOKEN}` },
              signal: AbortSignal.timeout(15000),
            });
            if (frameResp.ok) {
              const frameBuf = Buffer.from(await frameResp.arrayBuffer());
              if (frameBuf.length > 0) {
                fs.writeFileSync(localPath, frameBuf);
                hazard.frameImageUrl = `/api/media/${localName}`;
              }
            }
          } catch (e) {}
        }
      })
    );
  }

  return analysisData;
}

// Short-lived async Argus endpoints so multi-window video audits never hit proxy connection timeouts
app.post("/api/analyze-safety/start", async (req, res) => {
  try {
    const jobId = await submitMediaToArgus(req.body || {});
    return res.json({ success: true, jobId });
  } catch (error: any) {
    console.warn("Error in /api/analyze-safety/start:", error?.message || error);
    return res.status(500).json({
      success: false,
      error: error?.message || "Argus AI is offline. Please spin up your Runpod instance and try again.",
    });
  }
});

app.get("/api/analyze-safety/jobs/:jobId", async (req, res) => {
  const { jobId } = req.params;
  try {
    const pollResp = await fetch(`${ARGUS_BASE_URL}/api/v1/audit/jobs/${encodeURIComponent(jobId)}`, {
      headers: { "Authorization": `Bearer ${ARGUS_BEARER_TOKEN}` },
      signal: AbortSignal.timeout(15000),
    });

    if (!pollResp.ok) {
      if (pollResp.status === 401 || pollResp.status === 403) {
        return res.status(pollResp.status).json({
          success: false,
          status: "failed",
          error: `Argus AI job status check failed (${pollResp.status}).`,
        });
      }
      return res.json({
        success: true,
        job_id: jobId,
        status: "running",
        stage: "polling",
        httpStatus: pollResp.status,
        message: "Waiting for Argus AI worker...",
      });
    }

    const pollJson: any = await pollResp.json().catch(() => null);
    if (!pollJson) {
      return res.json({
        success: true,
        job_id: jobId,
        status: "running",
        stage: "polling",
        message: "Waiting for Argus AI worker...",
      });
    }

    // If queued behind another job on the single-GPU Runpod worker, fetch queue position & active job progress
    if (pollJson.status === "queued") {
      try {
        const listResp = await fetch(`${ARGUS_BASE_URL}/api/v1/audit/jobs`, {
          headers: { "Authorization": `Bearer ${ARGUS_BEARER_TOKEN}` },
          signal: AbortSignal.timeout(6000),
        });
        if (listResp.ok) {
          const listJson: any = await listResp.json().catch(() => null);
          const jobs: any[] = Array.isArray(listJson?.jobs) ? listJson.jobs : [];
          const activeJobs = jobs.filter((j) => j.status === "running" || j.status === "queued");
          const runningJob = activeJobs.find((j) => j.status === "running");
          const currentCreated = pollJson.created_at ? Date.parse(pollJson.created_at) : Infinity;
          const jobsAhead = activeJobs.filter((j) => {
            if (j.job_id === jobId) return false;
            if (j.status === "running") return true;
            const c = j.created_at ? Date.parse(j.created_at) : Infinity;
            return c < currentCreated;
          }).length;
          const queuePosition = jobsAhead + 1;
          const activeProgress = typeof runningJob?.progress === "number" ? runningJob.progress : undefined;
          const activeMsg = runningJob?.message || "";
          const queueLabel = jobsAhead > 0
            ? `Queued (#${queuePosition} in GPU queue, ${jobsAhead} job${jobsAhead === 1 ? "" : "s"} ahead)`
            : "Queued (next for GPU worker)";
          const activeDetail = activeProgress !== undefined
            ? ` — Current GPU job at ${activeProgress}%${activeMsg ? `: ${activeMsg}` : ""}`
            : "";

          return res.json({
            success: true,
            ...pollJson,
            queuePosition,
            jobsAhead,
            activeJobProgress: activeProgress,
            activeJobMessage: activeMsg,
            message: `${queueLabel}${activeDetail}`,
          });
        }
      } catch (queueErr) {}
    }

    return res.json({ success: true, ...pollJson });
  } catch (err: any) {
    // Transient network/proxy glitch while Runpod is busy — keep client polling
    return res.json({
      success: true,
      job_id: jobId,
      status: "running",
      stage: "polling",
      message: "Inspecting media on Argus AI...",
    });
  }
});

app.get("/api/analyze-safety/jobs/:jobId/result", async (req, res) => {
  const { jobId } = req.params;
  try {
    const analysisData = await fetchArgusJobResult(jobId);
    return res.json({
      success: true,
      data: analysisData,
      analyzedAt: new Date().toISOString(),
      engine: "Argus AI (Runpod)",
    });
  } catch (error: any) {
    console.warn("Error in /api/analyze-safety/jobs/:jobId/result:", error?.message || error);
    return res.status(500).json({
      success: false,
      error: error?.message || "Failed to retrieve Argus AI audit result.",
    });
  }
});

// AI Safety Hazard Analysis endpoint (Integrated with Argus AI headless API at Runpod)
app.post("/api/analyze-safety", async (req, res) => {
  const wantsStream = Boolean(req.body?.stream);

  const sendEvent = (payload: Record<string, any>) => {
    if (wantsStream && !res.writableEnded) {
      res.write(`${JSON.stringify(payload)}\n`);
    }
  };

  if (wantsStream) {
    res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
  }

  let tempMediaFilePath: string | null = null;

  try {
    const jobId = await submitMediaToArgus(req.body || {}, (stage, message) => {
      sendEvent({ type: "progress", stage, message });
    });

    sendEvent({
      type: "progress",
      stage: "polling",
      message: `Argus AI job ${jobId} submitted. Inspecting hazards...`,
    });

    let completed = false;
    const pollStartedAt = Date.now();
    const maxPollDurationMs = 60 * 60 * 1000;

    while (!completed) {
      if (Date.now() - pollStartedAt > maxPollDurationMs) {
        throw new Error("Argus AI audit timed out waiting for completion.");
      }

      await new Promise((resolve) => setTimeout(resolve, 2500));

      let pollResp: Response;
      try {
        pollResp = await fetch(`${ARGUS_BASE_URL}/api/v1/audit/jobs/${jobId}`, {
          headers: { "Authorization": `Bearer ${ARGUS_BEARER_TOKEN}` },
          signal: AbortSignal.timeout(15000),
        });
      } catch (e) {
        sendEvent({
          type: "progress",
          stage: "polling",
          message: "Waiting for Argus AI worker...",
        });
        continue;
      }

      if (!pollResp.ok) {
        if (pollResp.status === 401 || pollResp.status === 403 || pollResp.status === 404) {
          throw new Error(`Argus AI job polling failed (${pollResp.status}).`);
        }
        continue;
      }

      const pollJson: any = await pollResp.json().catch(() => null);
      if (!pollJson) continue;
      if (pollJson.message || pollJson.stage) {
        const pct = typeof pollJson.progress === "number" ? ` (${pollJson.progress}%)` : "";
        sendEvent({
          type: "progress",
          stage: pollJson.stage || "polling",
          message: `${pollJson.message || "Inspecting media..."}${pct}`,
        });
      }

      if (pollJson.status === "completed") {
        completed = true;
        break;
      } else if (pollJson.status === "failed" || pollJson.status === "error") {
        throw new Error(pollJson.error || pollJson.message || "Argus AI audit job failed.");
      }
    }

    sendEvent({
      type: "progress",
      stage: "fetching",
      message: "Fetching finalized audit report and evidence frames...",
    });

    const analysisData = await fetchArgusJobResult(jobId);

    const payload = {
      success: true,
      data: analysisData,
      analyzedAt: new Date().toISOString(),
      engine: "Argus AI (Runpod)",
    };

    sendEvent({ type: "result", ...payload });
    if (wantsStream) {
      return res.end();
    }
    return res.json(payload);
  } catch (error: any) {
    console.warn("Argus AI analysis warning:", error?.message || error);
    const errMsg = error?.message || "Argus AI is offline. Please spin up your Runpod instance and try again.";
    if (wantsStream) {
      sendEvent({ type: "error", success: false, error: errMsg });
      return res.end();
    }
    return res.status(500).json({
      success: false,
      error: errMsg,
    });
  } finally {
    if (tempMediaFilePath && fs.existsSync(tempMediaFilePath)) {
      try {
        fs.unlinkSync(tempMediaFilePath);
      } catch (e) {}
    }
  }
});

// Mock user store / synchronization endpoint
let mockUserData: Record<string, any> = {
  "user@gocsps.com": {
    email: "user@gocsps.com",
    name: "Alex Rivera",
    role: "Senior Safety Inspector",
    company: "GoCSPS Industrial Solutions",
    subscribed: true,
    plan: "Pro Safety Pass",
    subscriptionExpires: "2027-08-01",
    lastSynced: new Date().toISOString(),
    gallery: [
      {
        id: "gal-user-1",
        title: "Alex - Scaffolding Integrity Check",
        type: "photo",
        source: "ar_glasses",
        url: "https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=800&q=80",
        createdAt: new Date().toISOString(),
        fileSize: "4.2 MB",
        safetyScore: 88,
        riskLevel: "LOW",
        tags: ["Scaffolding", "Inspection"],
      },
    ],
  },
  "jeremy.urpman@gocsps.com": {
    email: "jeremy.urpman@gocsps.com",
    name: "Jeremy Urpman",
    role: "Lead Safety Director",
    company: "GoCSPS Enterprise HQ",
    subscribed: true,
    plan: "Enterprise Safety Suite",
    subscriptionExpires: "2027-12-31",
    lastSynced: new Date().toISOString(),
    gallery: [
      {
        id: "gal-jeremy-corporate-1",
        title: "Jeremy Corporate - Substation Audit",
        type: "photo",
        source: "ar_glasses",
        url: "https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80",
        createdAt: new Date().toISOString(),
        fileSize: "5.1 MB",
        safetyScore: 94,
        riskLevel: "LOW",
        tags: ["High Voltage", "GoCSPS Corporate"],
      },
    ],
  },
  "jeremyurpman3@gmail.com": {
    email: "jeremyurpman3@gmail.com",
    name: "Jeremy Urpman",
    role: "Field Safety Auditor",
    company: "Apex Field Solutions",
    subscribed: true,
    plan: "Pro Safety Pass",
    subscriptionExpires: "2027-08-01",
    lastSynced: new Date().toISOString(),
    gallery: [
      {
        id: "gal-jeremy-gmail-1",
        title: "Personal Vault - Machine Shop Floor",
        type: "photo",
        source: "upload",
        url: "https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=800&q=80",
        createdAt: new Date().toISOString(),
        fileSize: "3.8 MB",
        safetyScore: 72,
        riskLevel: "MODERATE",
        tags: ["Personal Vault", "Machine Shop"],
      },
    ],
  },
};

// Disk Persistence for Cross-Device Account Sync
const USERS_FILE_PATH = path.join(process.cwd(), "data", "users.json");

function loadUsersData(): Record<string, any> {
  try {
    if (fs.existsSync(USERS_FILE_PATH)) {
      const data = fs.readFileSync(USERS_FILE_PATH, "utf-8");
      return JSON.parse(data);
    }
  } catch (err) {
    console.error("Failed to read persistent users file:", err);
  }
  return {};
}

function saveUsersData(data: Record<string, any>) {
  try {
    const dir = path.dirname(USERS_FILE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(USERS_FILE_PATH, JSON.stringify(data, null, 2), "utf-8");
  } catch (err) {
    console.error("Failed to write persistent users file:", err);
  }
}

// Initialize seed data with disk file data
const diskUsers = loadUsersData();
mockUserData = { ...mockUserData, ...diskUsers };

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required." });
  }

  const normalizedEmail = email.trim().toLowerCase();

  // Reload disk users to get any accounts created from another phone/device
  const currentDiskUsers = loadUsersData();
  mockUserData = { ...mockUserData, ...currentDiskUsers };

  let user = mockUserData[normalizedEmail];
  if (!user) {
    return res.status(404).json({
      error: "No account found for this email. Please click 'Create an Account' below to subscribe & sign up."
    });
  }

  // Validate stored password if available
  if (user.password && user.password !== password) {
    return res.status(401).json({ error: "Incorrect password. Please check your credentials." });
  }

  if (normalizedEmail === 'jeremy.urpman@gocsps.com') {
    user.credits = 999999;
  } else if (user.credits === undefined) {
    user.credits = 50;
  }

  res.json({
    success: true,
    token: `gocsps-token-${Date.now()}`,
    user,
  });
});

app.post("/api/auth/signup", (req, res) => {
  const { email, password, name, role, company, plan, cardNumberLast4 } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required." });
  }

  const normalizedEmail = email.trim().toLowerCase();

  // Reload disk users to check if account already registered on another device
  const currentDiskUsers = loadUsersData();
  mockUserData = { ...mockUserData, ...currentDiskUsers };

  const newUser = {
    email: normalizedEmail,
    password: password, // Saved for cross-device authentication
    name: name || "New Safety Officer",
    role: role || "Safety Engineer",
    company: company || "GoCSPS Enterprise",
    subscribed: true,
    plan: plan || "Pro Safety Pass",
    subscriptionExpires: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    cardNumberLast4: cardNumberLast4 || "4242",
    lastSynced: new Date().toISOString(),
    gallery: [], // Distinct account-isolated gallery (blank as requested)
    credits: normalizedEmail === 'jeremy.urpman@gocsps.com' ? 999999 : 50,
  };

  mockUserData[normalizedEmail] = newUser;
  saveUsersData(mockUserData);

  res.json({
    success: true,
    token: `gocsps-token-${Date.now()}`,
    user: newUser,
  });
});

app.post("/api/user/sync", (req, res) => {
  const { email, gallery, settings, userProfile } = req.body;
  const normalizedEmail = email ? email.trim().toLowerCase() : "";

  if (normalizedEmail) {
    const currentDiskUsers = loadUsersData();
    mockUserData = { ...mockUserData, ...currentDiskUsers };

    if (!mockUserData[normalizedEmail]) {
      mockUserData[normalizedEmail] = {
        email: normalizedEmail,
        name: "Safety Inspector",
        role: "Field Auditor",
        company: "GoCSPS Enterprise",
        subscribed: true,
        plan: "Pro Safety Pass",
        lastSynced: new Date().toISOString(),
        gallery: [],
      };
    }

    mockUserData[normalizedEmail].lastSynced = new Date().toISOString();
    
    if (userProfile) {
      const existingGal = mockUserData[normalizedEmail].gallery || [];
      mockUserData[normalizedEmail] = {
        ...mockUserData[normalizedEmail],
        ...userProfile,
        gallery: existingGal,
      };
    }

    if (Array.isArray(gallery)) {
      mockUserData[normalizedEmail].gallery = gallery;
    }

    saveUsersData(mockUserData);
  }

  res.json({
    success: true,
    syncedAt: new Date().toISOString(),
    serverMessage: "Personal data and account profile synchronized with GoCSPS Cloud.",
    user: normalizedEmail ? mockUserData[normalizedEmail] : null,
  });
});

// Server-side persistent media upload route (supports raw binary stream & JSON base64 for videos & photos)
// Automatically normalizes phone-recorded videos (.mov, HEVC, 10-bit HDR, .3gp, etc.) to browser-universal H.264 MP4 + JPEG thumbnail
app.post("/api/media/upload", express.raw({ type: "*/*", limit: "500mb" }), async (req, res) => {
  try {
    let buffer: Buffer | null = null;
    let mime = (req.query.mimeType as string) || (req.headers["content-type"] as string) || "";
    let fileId = (req.query.fileId as string) || (req.headers["x-file-id"] as string);
    const originalFileName = (req.query.fileName as string) || "";

    // 1. Check if request body was parsed as JSON by earlier middleware or passed as base64 object
    if (req.body && typeof req.body === "object" && !(req.body instanceof Buffer) && req.body.fileBase64) {
      const cleanBase64 = req.body.fileBase64.replace(/^data:[^;]+;base64,/, "");
      buffer = Buffer.from(cleanBase64, "base64");
      if (req.body.mimeType) mime = req.body.mimeType;
      if (req.body.fileId) fileId = req.body.fileId;
    } else if (req.body && req.body instanceof Buffer && req.body.length > 0) {
      // 2. Binary buffer sent directly
      buffer = req.body;
    } else if (typeof req.body === "string" && req.body.length > 0) {
      try {
        const parsed = JSON.parse(req.body);
        if (parsed.fileBase64) {
          const cleanBase64 = parsed.fileBase64.replace(/^data:[^;]+;base64,/, "");
          buffer = Buffer.from(cleanBase64, "base64");
          if (parsed.mimeType) mime = parsed.mimeType;
          if (parsed.fileId) fileId = parsed.fileId;
        }
      } catch (e) {
        buffer = Buffer.from(req.body);
      }
    }

    if (!buffer || buffer.length === 0) {
      return res.status(400).json({ error: "No media file binary or base64 data provided" });
    }

    const lowerMime = mime.toLowerCase();
    const lowerName = originalFileName.toLowerCase();
    const isImage =
      lowerMime.startsWith("image/") ||
      Boolean(lowerName.match(/\.(png|jpg|jpeg|webp|gif|bmp|heic|heif)$/i));
    const isVideo =
      !isImage &&
      (lowerMime.startsWith("video/") ||
        Boolean(lowerName.match(/\.(mp4|mov|m4v|webm|3gp|3g2|mkv|avi|ogv|ts|mts|wmv|flv)$/i)) ||
        lowerMime === "" ||
        lowerMime === "application/octet-stream");

    const idStr = fileId
      ? fileId.replace(/[^a-zA-Z0-9_-]/g, "_")
      : `media_${Date.now()}_${Math.floor(Math.random() * 10000)}`;

    if (isImage) {
      let ext = "jpg";
      if (lowerMime.includes("png") || lowerName.endsWith(".png")) ext = "png";
      else if (lowerMime.includes("webp") || lowerName.endsWith(".webp")) ext = "webp";
      else if (lowerMime.includes("gif") || lowerName.endsWith(".gif")) ext = "gif";

      const fileName = `${idStr}.${ext}`;
      const filePath = path.join(UPLOADS_DIR, fileName);
      fs.writeFileSync(filePath, buffer);

      return res.json({
        success: true,
        mediaId: fileName,
        url: `/api/media/${fileName}`,
        fileSize: `${(buffer.length / (1024 * 1024)).toFixed(1)} MB`,
      });
    }

    // Video upload: save raw bytes first, then inspect & normalize to universal H.264 yuv420p MP4
    let rawExt = "mp4";
    const nameExtMatch = lowerName.match(/\.([a-z0-9]+)$/);
    if (nameExtMatch) rawExt = nameExtMatch[1];
    else if (lowerMime.includes("webm")) rawExt = "webm";
    else if (lowerMime.includes("quicktime") || lowerMime.includes("mov")) rawExt = "mov";
    else if (lowerMime.includes("3gpp")) rawExt = "3gp";
    else if (lowerMime.includes("matroska")) rawExt = "mkv";

    const rawFileName = `raw_${idStr}_${Date.now()}.${rawExt}`;
    const rawFilePath = path.join(UPLOADS_DIR, rawFileName);
    const finalFileName = `${idStr}.mp4`;
    const finalFilePath = path.join(UPLOADS_DIR, finalFileName);
    const thumbFileName = `${idStr}_thumb.jpg`;
    const thumbFilePath = path.join(UPLOADS_DIR, thumbFileName);

    fs.writeFileSync(rawFilePath, buffer);

    let normalized = false;
    try {
      // Probe video codec, pixel format, and rotation
      let codecName = "";
      let pixFmt = "";
      let hasRotation = false;
      try {
        const { stdout } = await execFileAsync("ffprobe", [
          "-v",
          "quiet",
          "-print_format",
          "json",
          "-show_streams",
          rawFilePath,
        ]);
        const probe = JSON.parse(stdout || "{}");
        const videoStream = Array.isArray(probe.streams)
          ? probe.streams.find((s: any) => s.codec_type === "video")
          : null;
        if (videoStream) {
          codecName = (videoStream.codec_name || "").toLowerCase();
          pixFmt = (videoStream.pix_fmt || "").toLowerCase();
          const rotTag = videoStream.tags?.rotate;
          const sideData = Array.isArray(videoStream.side_data_list)
            ? videoStream.side_data_list.some((sd: any) => sd.rotation && Number(sd.rotation) !== 0)
            : false;
          hasRotation = Boolean((rotTag && Number(rotTag) !== 0) || sideData);
        }
      } catch (probeErr) {
        console.warn("ffprobe inspection failed, will transcode directly:", probeErr);
      }

      const isAlreadyUniversalMp4 =
        rawExt === "mp4" &&
        codecName === "h264" &&
        pixFmt === "yuv420p" &&
        !hasRotation;

      if (isAlreadyUniversalMp4) {
        // Fast remux with moov atom moved to front for instant streaming
        await execFileAsync("ffmpeg", [
          "-y",
          "-i",
          rawFilePath,
          "-c",
          "copy",
          "-movflags",
          "+faststart",
          finalFilePath,
        ]);
        normalized = true;
      } else {
        // Transcode phone recordings (.mov, HEVC/H.265, 10-bit HDR, .3gp, .webm, rotated portrait, etc.)
        // into universally playable 8-bit H.264 + AAC MP4
        try {
          await execFileAsync("ffmpeg", [
            "-y",
            "-i",
            rawFilePath,
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "23",
            "-profile:v",
            "main",
            "-level",
            "4.0",
            "-pix_fmt",
            "yuv420p",
            "-vf",
            "scale='if(gt(iw,ih),min(1280,trunc(iw/2)*2),-2)':'if(gt(iw,ih),-2,min(1280,trunc(ih/2)*2))'",
            "-c:a",
            "aac",
            "-b:a",
            "128k",
            "-ac",
            "2",
            "-movflags",
            "+faststart",
            finalFilePath,
          ]);
          normalized = true;
        } catch (audioOrScaleErr) {
          console.warn("Primary ffmpeg transcode failed, retrying without audio stream:", audioOrScaleErr);
          await execFileAsync("ffmpeg", [
            "-y",
            "-i",
            rawFilePath,
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "23",
            "-pix_fmt",
            "yuv420p",
            "-vf",
            "scale='if(gt(iw,ih),min(1280,trunc(iw/2)*2),-2)':'if(gt(iw,ih),-2,min(1280,trunc(ih/2)*2))'",
            "-an",
            "-movflags",
            "+faststart",
            finalFilePath,
          ]);
          normalized = true;
        }
      }
    } catch (ffmpegErr) {
      console.warn("ffmpeg normalization failed, falling back to raw uploaded video:", ffmpegErr);
    }

    let servedFileName = finalFileName;
    if (normalized && fs.existsSync(finalFilePath)) {
      try {
        if (fs.existsSync(rawFilePath)) fs.unlinkSync(rawFilePath);
      } catch (e) {}
    } else {
      // Fallback: keep raw file under idStr
      servedFileName = `${idStr}.${rawExt}`;
      const fallbackPath = path.join(UPLOADS_DIR, servedFileName);
      if (fs.existsSync(rawFilePath)) {
        fs.renameSync(rawFilePath, fallbackPath);
      }
    }

    const activeVideoPath = path.join(UPLOADS_DIR, servedFileName);

    // Generate JPEG thumbnail from normalized video
    let thumbUrl: string | undefined = undefined;
    try {
      await execFileAsync("ffmpeg", [
        "-y",
        "-ss",
        "00:00:00.5",
        "-i",
        activeVideoPath,
        "-vframes",
        "1",
        "-q:v",
        "3",
        thumbFilePath,
      ]);
      if (!fs.existsSync(thumbFilePath) || fs.statSync(thumbFilePath).size === 0) {
        await execFileAsync("ffmpeg", [
          "-y",
          "-ss",
          "0",
          "-i",
          activeVideoPath,
          "-vframes",
          "1",
          "-q:v",
          "3",
          thumbFilePath,
        ]);
      }
      if (fs.existsSync(thumbFilePath) && fs.statSync(thumbFilePath).size > 0) {
        thumbUrl = `/api/media/${thumbFileName}`;
      }
    } catch (thumbErr) {
      console.warn("Could not generate server video thumbnail:", thumbErr);
    }

    const finalStats = fs.existsSync(activeVideoPath) ? fs.statSync(activeVideoPath) : null;
    const sizeMb = finalStats ? (finalStats.size / (1024 * 1024)).toFixed(1) : (buffer.length / (1024 * 1024)).toFixed(1);

    return res.json({
      success: true,
      mediaId: servedFileName,
      url: `/api/media/${servedFileName}`,
      thumbnailUrl: thumbUrl,
      mimeType: "video/mp4",
      fileSize: `${sizeMb} MB`,
    });
  } catch (err: any) {
    console.error("Error storing uploaded media on server:", err);
    return res.status(500).json({ error: "Failed to store media file on server" });
  }
});

// Extract high-resolution JPEG frames at specific timestamps from a server-stored video
app.post("/api/media/extract-frames", async (req, res) => {
  try {
    const { mediaUrl, timestamps, itemId } = req.body || {};
    if (!mediaUrl || typeof mediaUrl !== "string" || !mediaUrl.startsWith("/api/media/")) {
      return res.status(400).json({ error: "Valid /api/media/... URL is required." });
    }
    if (!Array.isArray(timestamps) || timestamps.length === 0) {
      return res.json({ success: true, frames: [] });
    }

    const sanitizedMediaName = path.basename(mediaUrl.split("?")[0]);
    const videoPath = path.join(UPLOADS_DIR, sanitizedMediaName);
    if (!fs.existsSync(videoPath)) {
      return res.status(404).json({ error: "Video file not found on server." });
    }

    // Probe total video duration to clamp out-of-range timestamps safely
    let duration = 0;
    try {
      const { stdout } = await execFileAsync("ffprobe", [
        "-v",
        "quiet",
        "-print_format",
        "json",
        "-show_format",
        videoPath,
      ]);
      const probe = JSON.parse(stdout || "{}");
      const parsedDur = parseFloat(probe.format?.duration || "0");
      if (!isNaN(parsedDur) && parsedDur > 0) {
        duration = parsedDur;
      }
    } catch (e) {}

    const baseId = (itemId || sanitizedMediaName.replace(/\.[^/.]+$/, "")).replace(/[^a-zA-Z0-9_-]/g, "_");
    const stampBatch = Date.now();
    const frames: { index: number; timestampSeconds: number; url: string | null }[] = [];

    for (let i = 0; i < timestamps.length; i++) {
      const rawSec = Number(timestamps[i]);
      const requestedSec = isNaN(rawSec) || rawSec < 0 ? 0 : rawSec;
      const clampedSec = duration > 0.2 ? Math.min(requestedSec, Math.max(0, duration - 0.15)) : requestedSec;
      const outFileName = `frame_${baseId}_${i}_${Math.round(requestedSec * 10)}_${stampBatch}.jpg`;
      const outFilePath = path.join(UPLOADS_DIR, outFileName);

      try {
        await execFileAsync("ffmpeg", [
          "-y",
          "-ss",
          clampedSec.toFixed(2),
          "-i",
          videoPath,
          "-vframes",
          "1",
          "-q:v",
          "2",
          "-vf",
          "scale='if(gt(iw,ih),min(960,trunc(iw/2)*2),-2)':'if(gt(iw,ih),-2,min(960,trunc(ih/2)*2))'",
          outFilePath,
        ]);

        if (!fs.existsSync(outFilePath) || fs.statSync(outFilePath).size === 0) {
          await execFileAsync("ffmpeg", [
            "-y",
            "-ss",
            "0",
            "-i",
            videoPath,
            "-vframes",
            "1",
            "-q:v",
            "2",
            outFilePath,
          ]);
        }

        if (fs.existsSync(outFilePath) && fs.statSync(outFilePath).size > 0) {
          frames.push({ index: i, timestampSeconds: requestedSec, url: `/api/media/${outFileName}` });
        } else {
          frames.push({ index: i, timestampSeconds: requestedSec, url: null });
        }
      } catch (frameErr) {
        console.warn(`Could not extract frame at ${clampedSec}s:`, frameErr);
        frames.push({ index: i, timestampSeconds: requestedSec, url: null });
      }
    }

    return res.json({ success: true, frames });
  } catch (err: any) {
    console.error("Error extracting video frames:", err);
    return res.status(500).json({ error: "Failed to extract video frames" });
  }
});

// Server-side persistent media stream/serve route
app.get("/api/media/:mediaId", (req, res) => {
  const { mediaId } = req.params;
  const sanitizedFileName = path.basename(mediaId); // Prevents path traversal
  const filePath = path.join(UPLOADS_DIR, sanitizedFileName);

  if (fs.existsSync(filePath)) {
    const ext = path.extname(sanitizedFileName).toLowerCase();
    if (ext === ".mp4") res.type("video/mp4");
    else if (ext === ".webm") res.type("video/webm");
    else if (ext === ".mov") res.type("video/quicktime");
    else if (ext === ".jpg" || ext === ".jpeg") res.type("image/jpeg");
    else if (ext === ".png") res.type("image/png");

    res.setHeader("Cache-Control", "public, max-age=31536000");
    return res.sendFile(filePath, {
      acceptRanges: true,
    });
  } else {
    return res.status(404).send("Media file not found on GoCSPS cloud storage.");
  }
});

// Paywall & Payment Processing Endpoint
app.post("/api/create-checkout-session", async (req, res) => {
  try {
    const { planId, planName, price, billingCycle, userEmail, successUrl, cancelUrl } = req.body;
    const stripeSecretKey = process.env.STRIPE_SECRET_KEY;

    if (stripeSecretKey && stripeSecretKey.trim().length > 5) {
      try {
        // Dynamically import Stripe to avoid top-level crashes if key missing
        const StripeModule = await import("stripe");
        const Stripe = StripeModule.default || StripeModule;
        const stripe = new (Stripe as any)(stripeSecretKey, {
          apiVersion: "2025-01-27",
        });

        const baseUrl = req.headers.origin || process.env.APP_URL || "http://localhost:3000";

        const session = await stripe.checkout.sessions.create({
          payment_method_types: ["card"],
          customer_email: userEmail || undefined,
          line_items: [
            {
              price_data: {
                currency: "usd",
                product_data: {
                  name: `GoCSPS ${planName}`,
                  description: `Full access subscription (${billingCycle === "year" ? "Annual" : "Monthly"} plan)`,
                },
                unit_amount: Math.max(100, Math.round((price || 1) * 100)),
                recurring: {
                  interval: billingCycle === "year" ? "year" : "month",
                },
              },
              quantity: 1,
            },
          ],
          mode: "subscription",
          success_url: `${baseUrl}/?payment=success&plan=${encodeURIComponent(planName)}`,
          cancel_url: `${baseUrl}/?payment=cancel`,
        });

        return res.json({
          isLiveStripe: true,
          checkoutUrl: session.url,
          sessionId: session.id,
          message: "Stripe live checkout session created successfully.",
        });
      } catch (stripeErr: any) {
        console.error("Stripe Checkout Session Error:", stripeErr.message);
        // Fallback to simulated payment if test key fails
      }
    }

    // Fallback: Immediate test checkout receipt if STRIPE_SECRET_KEY is not configured yet
    const simulatedReceiptId = `GOCSPS-PAY-${Math.floor(100000 + Math.random() * 900000)}`;
    return res.json({
      isLiveStripe: false,
      checkoutUrl: null,
      receiptId: simulatedReceiptId,
      message: "Test Payment Processed! Add STRIPE_SECRET_KEY in Settings to route live payments directly to your bank account.",
      planName,
      amountPaid: `$${price}`,
      billingCycle,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to process paywall request" });
  }
});

// Bank Payout & Integration Status API
app.get("/api/payment-config", (_req, res) => {
  const hasStripeSecret = Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_SECRET_KEY.trim().length > 5);
  const publishableKey = process.env.STRIPE_PUBLISHABLE_KEY || "";
  res.json({
    hasStripeSecret,
    publishableKey,
    payoutProvider: "Stripe Payouts (Direct Bank ACH / Debit Card)",
    supportedBanks: "All US & Global Banks (Chase, Bank of America, Wells Fargo, Citi, Credit Unions, Revolut, Wise, Monzo, etc.)",
    instructions: [
      "1. Go to https://dashboard.stripe.com and sign up or log in.",
      "2. Go to Settings -> Payouts and enter your Routing & Account numbers for direct deposit.",
      "3. Go to Developers -> API Keys and copy your Secret Key (starts with sk_live_ or sk_test_).",
      "4. Paste your STRIPE_SECRET_KEY into AI Studio Project Settings.",
      "5. All customer paywall subscription payments will now flow directly into your bank account on a 2-day rolling payout schedule!"
    ]
  });
});


async function startServer() {
  // Vite middleware for development vs static serve for production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[GoCSPS Mobile Server] Running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
