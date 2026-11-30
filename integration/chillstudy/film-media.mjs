const filmRoute = '/sky-journey/films/647rc2/';
async function serveFilm(request, env, name) {
  const media = filmManifest[name];
  if (!media || !Object.hasOwn(filmManifest, name)) return new Response(null, {status: 404});
  const bucket = env.SKY_ASSETS || env.MEDIA;
  if (!bucket) return new Response(null, {status: 503});

  const etag = '"' + media.etag + '"';
  const headers = new Headers({
    'Content-Type': name.endsWith('.mp4') ? 'video/mp4' : 'image/webp',
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Accept-Ranges': 'bytes',
    'X-Content-Type-Options': 'nosniff',
    'ETag': etag
  });
  const range = request.headers.get('Range');
  if (request.headers.get('If-None-Match') === etag) return new Response(null, {status: 304, headers});
  let start = 0;
  let end = media.bytes - 1;
  let status = 200;
  const ifRange = request.headers.get('If-Range');
  if (range && (!ifRange || ifRange === etag)) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
    if (match && (match[1] || match[2])) {
      if (match[1]) {
        start = Number(match[1]);
        if (match[2]) end = Math.min(end, Number(match[2]));
      } else {
        start = Math.max(0, media.bytes - Number(match[2]));
      }
    }
    if (!match || (!match[1] && !match[2]) || start > end) {
      headers.set('Content-Range', 'bytes */' + media.bytes);
      return new Response(null, {status: 416, headers});
    }
    headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + media.bytes);
    status = 206;
  }
  headers.set('Content-Length', String(end - start + 1));
  if (request.method === 'HEAD') return new Response(null, {status, headers});

  let partStart = 0;
  const chunks = media.sizes.flatMap((size, index) => {
    const chunkStart = partStart;
    partStart += size;
    const offset = Math.max(start - chunkStart, 0);
    const length = Math.min(end - chunkStart + 1, size) - offset;
    return length > 0 ? [{key: 'sky-journey/films-647rc2/' + name + '-' + String(index).padStart(2, '0'), offset, length}] : [];
  });
  async function readChunk(chunk) {
    const value = await bucket.get(chunk.key, {range: {offset: chunk.offset, length: chunk.length}});
    return value?.body.getReader();
  }
  let index = 0;
  let reader = await readChunk(chunks[index]);
  if (!reader) return new Response('Media unavailable', {status: 503});
  const stream = new ReadableStream({
    async pull(controller) {
      while (reader) {
        const block = await reader.read();
        if (!block.done) {
          controller.enqueue(block.value);
          return;
        }
        reader.releaseLock();
        if (++index === chunks.length) {
          reader = null;
          controller.close();
          return;
        }
        reader = await readChunk(chunks[index]);
        if (!reader) controller.error(new Error('Media unavailable'));
      }
    },
    cancel(reason) { return reader?.cancel(reason); }
  });
  return new Response(stream, {status, headers});
}
