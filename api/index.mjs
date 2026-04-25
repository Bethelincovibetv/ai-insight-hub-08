import app from "../dist/server/index.js";

function getRequestUrl(req) {
  const proto = req.headers["x-forwarded-proto"] || "https";
  const host = req.headers["x-forwarded-host"] || req.headers.host || "localhost";
  return `${proto}://${host}${req.url || "/"}`;
}

function toHeaders(headers) {
  const result = new Headers();

  for (const [key, value] of Object.entries(headers)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item !== undefined) result.append(key, item);
      }
      continue;
    }

    if (value !== undefined) result.set(key, value);
  }

  return result;
}

async function sendResponse(res, response) {
  res.statusCode = response.status;
  response.headers.forEach((value, key) => {
    res.setHeader(key, value);
  });

  if (!response.body) {
    res.end();
    return;
  }

  const reader = response.body.getReader();

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(Buffer.from(value));
    }
    res.end();
  } catch (error) {
    res.destroy(error);
  }
}

export default async function handler(req, res) {
  const method = req.method || "GET";
  const requestInit = {
    method,
    headers: toHeaders(req.headers),
  };

  if (method !== "GET" && method !== "HEAD") {
    requestInit.body = req;
    requestInit.duplex = "half";
  }

  const request = new Request(getRequestUrl(req), requestInit);
  const response = await app.fetch(request);

  await sendResponse(res, response);
}
