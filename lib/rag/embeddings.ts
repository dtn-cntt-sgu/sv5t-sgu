import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

async function loadEncoder() {
  const { env, pipeline } = await import("@huggingface/transformers");
  const name = "Xenova/multilingual-e5-small";
  const revision = "761b726dd34fb83930e26aab4e9ac3899aa1fa78";
  env.cacheDir = join(tmpdir(), "sv5t-e5");
  const dir = join(env.cacheDir, name, revision);
  const cached = [
    "config.json",
    "tokenizer_config.json",
    "tokenizer.json",
    "onnx/model_quantized.onnx",
  ].every((file) => existsSync(join(dir, file)));
  return pipeline("feature-extraction", cached ? dir : name, {
    revision,
    dtype: "q8",
    local_files_only: cached,
    session_options: { intraOpNumThreads: 2, interOpNumThreads: 1 },
  });
}

let encoder: ReturnType<typeof loadEncoder> | undefined;
export async function embedQuery(prepared: string): Promise<number[]> {
  encoder ??= loadEncoder().catch((error) => {
    encoder = undefined;
    throw error;
  });
  const extract = await encoder;
  const tensor = await extract("query: " + prepared, {
    pooling: "mean",
    normalize: true,
  });
  const vector = Array.from(tensor.data as Float32Array);
  if (vector.length !== 384 || !vector.every(Number.isFinite))
    throw new Error("Invalid E5 vector");
  return vector;
}
