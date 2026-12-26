import assert from 'node:assert/strict';
import { test } from 'node:test';
import { modelSource } from '../../shared/voice-models.ts';

test('os modelos vêm da revisão testada, e só os da lista', () => {
  assert.deepEqual(modelSource('/ai/hf/onnx-community/silero-vad/resolve/main/onnx/model.onnx'), {
    url: 'https://huggingface.co/onnx-community/silero-vad/resolve/e71cae966052b992a7eca6b17738916ce0eca4ec/onnx/model.onnx',
    saved: 'hf/onnx-community/silero-vad/e71cae966052b992a7eca6b17738916ce0eca4ec/onnx/model.onnx',
  });
  assert.equal(modelSource('/ai/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js')?.url, 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js');
  for (const address of ['/ai/hf/outro/modelo/resolve/main/x.onnx', '/ai/hf/onnx-community/silero-vad/resolve/main/../../x', '/ai/npm/outro@1.0.0/x.js', '/ai/npm/onnxruntime-web@1.0.0/dist/../ort-wasm-simd-threaded.wasm', '/ai/', '/api/state']) assert.equal(modelSource(address), null, address);
});
