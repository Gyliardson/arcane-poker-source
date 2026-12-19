export type BootstrapProgress = 'server_boot' | 'reconnecting';

// The Pages Worker opts into this stream only when it has seen a startup response.
// Older Workers and warm requests still deliver their original JSON response.
export async function readBootstrapProgress(response: Response, onProgress: (state: BootstrapProgress) => void) {
  if (!response.headers.get('Content-Type')?.startsWith('application/x-ndjson') || !response.body) return response;
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) throw new Error('Bootstrap progress ended before the response');
      buffer += chunk.value;
      let newline = buffer.indexOf('\n');
      while (newline >= 0) {
        const record = JSON.parse(buffer.slice(0, newline));
        buffer = buffer.slice(newline + 1);
        if (record.state === 'server_boot') {
          onProgress('server_boot');
        } else {
          return new Response(record.body, { status: record.status, headers: record.headers });
        }
        newline = buffer.indexOf('\n');
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}
