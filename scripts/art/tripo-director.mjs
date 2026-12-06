import { writeFile } from 'node:fs/promises';

const key = process.env.TRIPO_API_KEY;
if (!key) throw new Error('Missing TRIPO_API_KEY');
const base = 'https://openapi.tripo3d.ai/v3';
async function request(path, body) {
  const response = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + key, ...(typeof body === 'string' && { 'Content-Type': 'application/json' }) },
    body,
    signal: AbortSignal.timeout(45000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.code !== 0) {
    throw new Error(`Tripo ${path.startsWith('/tasks/') ? 'status' : path}: HTTP ${response.status}, code ${result.code ?? 'unknown'}`);
  }
  return result.data;
}

let taskId = process.argv[2];
if (!taskId) {
  const account = await request('/account/balance');
  if (account.balance === 0) throw new Error('Tripo API key is valid, but the account has 0 API credits.');
  const form = new FormData();
  form.set('file', Bun.file('public/art/postmistress.webp'), 'postmistress.webp');
  const { file_token } = await request('/files', form);
  const task = await request('/generation/image-to-model', JSON.stringify({
    model: 'v3.1-20260211',
    input: file_token,
    texture: true,
    pbr: true,
    face_limit: 20000,
    delight: true,
  }));
  taskId = task.task_id;
  console.log('Tripo task', taskId);
}

for (let check = 0; check < 100; check++) {
  const task = await request('/tasks/' + taskId);
  if (task.status === 'success') {
    const url = task.output?.model_url;
    if (!url) throw new Error('Tripo completed without a model URL');
    const response = await fetch(url, { signal: AbortSignal.timeout(90000) });
    if (!response.ok) throw new Error(`Model download failed: HTTP ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.toString('ascii', 0, 4) !== 'glTF') throw new Error('Expected a GLB result');
    const destination = process.env.TRIPO_OUTPUT || '/tmp/ppe-director-raw.glb';
    await writeFile(destination, bytes);
    console.log('Downloaded GLB', bytes.length, destination);
    process.exit(0);
  }
  if (['failed', 'cancelled', 'banned', 'expired'].includes(task.status)) throw new Error('Tripo task ' + task.status);
  await Bun.sleep(4000);
}
throw new Error('Tripo is still processing task ' + taskId);
