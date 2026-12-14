import { gateway } from "@ai-sdk/gateway";
import { streamText } from "ai";
import { aiGatewayConfigured } from "@/lib/env.server";
import { handle, HttpError, rateLimit, requireSession, uuid } from "@/lib/http";
import { PauseError, runModelTask, StepError } from "@/lib/models/execute";
import { describeError } from "@/lib/models/errors";
import {
  acquireLease,
  generationDraft,
  generationKey,
  loadRun,
  pauseRun,
  prepareGeneration,
  recordGeneration,
  releaseLease,
} from "@/lib/workflow/orchestrator";

export const maxDuration = 300;

/**
 * Streams the master prompt as newline-delimited JSON events:
 *   {"t":"model","id":"..."}  {"t":"delta","v":"..."}  {"t":"done"}  {"t":"error","message":"..."}
 * Cancelling the request aborts the model call and releases its budget reservation.
 * If a draft already exists for this requirement version it is replayed, not regenerated.
 */
export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireSession();
    rateLimit(`generate:${s.userId}`, 6);
    if (!aiGatewayConfigured()) throw new HttpError(503, "AI Gateway is not configured.", "ai_not_configured");
    const id = uuid.parse((await params).id);
    const prep = await prepareGeneration(s, id);
    const existing = await generationDraft(s.db, prep.run);

    const encoder = new TextEncoder();
    const send = (controller: ReadableStreamDefaultController<Uint8Array>, event: Record<string, unknown>) =>
      controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));

    if (existing) {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          send(controller, { t: "model", id: existing.modelId });
          send(controller, { t: "delta", v: existing.body });
          send(controller, { t: "done" });
          controller.close();
        },
      });
      return new Response(stream, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" } });
    }

    let run = await acquireLease(s.db, prep.run);
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let written = 0;
        try {
          const { value, modelId, routing } = await runModelTask(
            {
              db: s.db,
              workspaceId: run.workspace_id,
              runId: run.id,
              userId: s.userId,
              confidential: prep.confidential,
              budget: prep.budget,
              signal: req.signal,
            },
            {
              role: "generation",
              purpose: "prompt_generation",
              idempotencyKey: generationKey(run),
              inputText: prep.system + prep.material,
              call: async (model, maxOutputTokens, abortSignal) => {
                const result = streamText({
                  model: gateway(model),
                  system: prep.system,
                  prompt: prep.material,
                  maxOutputTokens,
                  abortSignal,
                  maxRetries: 1,
                });
                let body = "";
                send(controller, { t: "model", id: model });
                try {
                  for await (const delta of result.textStream) {
                    body += delta;
                    written += delta.length;
                    send(controller, { t: "delta", v: delta });
                  }
                } catch (err) {
                  if (written > 0) {
                    // Output already reached the person: switching models silently would splice two drafts.
                    const e = new Error("The model stopped partway through.");
                    e.name = "PartialStreamError";
                    throw e;
                  }
                  throw err;
                }
                const [usage, providerMetadata, response] = await Promise.all([result.usage, result.providerMetadata, result.response]);
                if (!body.trim()) throw Object.assign(new Error("Empty response"), { name: "NoObjectGeneratedError" });
                return { value: body, usage, providerMetadata, requestId: response.id };
              },
            },
          );
          run = await loadRun(s.db, run.id);
          await recordGeneration(s, run, { body: value, modelId, routing });
          send(controller, { t: "done" });
        } catch (err) {
          const message =
            err instanceof PauseError || err instanceof StepError ? err.message : err instanceof Error ? err.message : describeError("unknown");
          send(controller, { t: "error", message, pause: err instanceof PauseError ? err.kind : undefined });
          if (err instanceof PauseError) {
            const latest = await loadRun(s.db, id).catch(() => null);
            if (latest?.lease_until) await releaseLease(s.db, latest).catch(() => undefined);
            await pauseRun(s, id, err).catch(() => undefined);
          }
        } finally {
          const latest = await loadRun(s.db, id).catch(() => null);
          if (latest?.lease_until) await releaseLease(s.db, latest).catch(() => undefined);
          controller.close();
        }
      },
    });

    return new Response(stream, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
  });
}

