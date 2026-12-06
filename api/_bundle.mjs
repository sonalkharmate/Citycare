var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// worker/lib.ts
var lib_exports = {};
__export(lib_exports, {
  HttpError: () => HttpError,
  audit: () => audit,
  bbox: () => bbox,
  clientIp: () => clientIp,
  haversine: () => haversine,
  json: () => json,
  nextReportTicket: () => nextReportTicket,
  nid: () => nid,
  notify: () => notify,
  nowIso: () => nowIso,
  parsePaging: () => parsePaging,
  purgeExpired: () => purgeExpired,
  rateLimit: () => rateLimit,
  readJson: () => readJson
});
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}
async function readJson(request) {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "Request body must be valid JSON.");
  }
}
function clientIp(request) {
  return request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}
async function audit(env, actor, action, entityType, entityId, details, ip = "unknown") {
  await env.DB.prepare(
    `INSERT INTO audit_log (id, actor_id, actor_name, action, entity_type, entity_id, details, ip, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    nid("aud"),
    actor?.id ?? null,
    actor?.fullName ?? "system",
    action,
    entityType,
    entityId,
    JSON.stringify(details ?? {}),
    ip,
    nowIso()
  ).run();
}
async function notify(env, userId, title, body, kind, reportId) {
  await env.DB.prepare(
    `INSERT INTO notifications (id, user_id, title, body, kind, report_id, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
  ).bind(nid("ntf"), userId, title, body, kind, reportId ?? null, nowIso()).run();
}
function haversine(lat1, lng1, lat2, lng2) {
  const R = 6371e3;
  const toRad = (d) => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
function bbox(lat, lng, metres) {
  const latDelta = metres / 111320;
  const lngDelta = metres / (111320 * Math.max(0.2, Math.cos(lat * Math.PI / 180)));
  return { minLat: lat - latDelta, maxLat: lat + latDelta, minLng: lng - lngDelta, maxLng: lng + lngDelta };
}
async function nextReportTicket(env) {
  const year = (/* @__PURE__ */ new Date()).getUTCFullYear();
  const name = `report_${year}`;
  await env.DB.prepare(
    `INSERT INTO counters (name, value) VALUES (?, 0) ON CONFLICT(name) DO NOTHING`
  ).bind(name).run();
  const row = await env.DB.prepare(
    `UPDATE counters SET value = value + 1 WHERE name = ? RETURNING value`
  ).bind(name).first();
  const seq = String(row?.value ?? 1).padStart(6, "0");
  return `CC-${year}-${seq}`;
}
async function rateLimit(env, key, limit, windowSeconds) {
  const now = Date.now();
  const row = await env.DB.prepare(`SELECT window_start, count FROM rate_limits WHERE key = ?`).bind(key).first();
  if (!row) {
    await env.DB.prepare(`INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)`).bind(key, new Date(now).toISOString()).run();
    return true;
  }
  const started = new Date(row.window_start).getTime();
  if (now - started > windowSeconds * 1e3) {
    await env.DB.prepare(`UPDATE rate_limits SET window_start = ?, count = 1 WHERE key = ?`).bind(new Date(now).toISOString(), key).run();
    return true;
  }
  if (row.count >= limit) return false;
  await env.DB.prepare(`UPDATE rate_limits SET count = count + 1 WHERE key = ?`).bind(key).run();
  return true;
}
async function purgeExpired(env) {
  const now = nowIso();
  const retentionDays = Math.max(1, Number(env.AUDIT_RETENTION_DAYS ?? 180) || 180);
  const auditCutoff = new Date(Date.now() - retentionDays * 864e5).toISOString();
  const rateCutoff = new Date(Date.now() - 7 * 864e5).toISOString();
  const results = await env.DB.batch([
    env.DB.prepare(`DELETE FROM sessions WHERE expires_at < ?`).bind(now),
    env.DB.prepare(`DELETE FROM rate_limits WHERE window_start < ?`).bind(rateCutoff),
    env.DB.prepare(`DELETE FROM audit_log WHERE created_at < ?`).bind(auditCutoff)
  ]);
  const changes = (result) => Number(result?.meta?.changes ?? 0);
  return {
    sessions: changes(results[0]),
    rateLimits: changes(results[1]),
    auditLogs: changes(results[2]),
    auditRetentionDays: retentionDays,
    ranAt: now
  };
}
function parsePaging(url, defaultLimit = 20, maxLimit = 100) {
  const limit = Math.min(maxLimit, Math.max(1, Number(url.searchParams.get("limit") ?? defaultLimit)));
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
  return { limit, offset: (page - 1) * limit, page };
}
var HttpError, nowIso, nid;
var init_lib = __esm({
  "worker/lib.ts"() {
    "use strict";
    HttpError = class extends Error {
      status;
      constructor(status, message) {
        super(message);
        this.status = status;
      }
    };
    nowIso = () => (/* @__PURE__ */ new Date()).toISOString();
    nid = (prefix) => `${prefix}_${crypto.randomUUID()}`;
  }
});

// node_modules/hono/dist/http-exception.js
var HTTPException = class extends Error {
  res;
  status;
  /**
  * Creates an instance of `HTTPException`.
  * @param status - HTTP status code for the exception. Defaults to 500.
  * @param options - Additional options for the exception.
  */
  constructor(status = 500, options) {
    super(options?.message, { cause: options?.cause });
    this.res = options?.res;
    this.status = status;
  }
  /**
  * Returns the response object associated with the exception.
  * If a response object is not provided, a new response is created with the error message and status code.
  * @returns The response object.
  */
  getResponse() {
    if (this.res) return new Response(this.res.body, {
      status: this.status,
      headers: this.res.headers
    });
    return new Response(this.message, { status: this.status });
  }
};

// node_modules/hono/dist/request/constants.js
var GET_MATCH_RESULT = Symbol();

// node_modules/hono/dist/utils/buffer.js
var bufferToFormData = (arrayBuffer, contentType) => {
  return new Response(arrayBuffer, { headers: { "Content-Type": contentType.replace(/^[^;]+/, (mediaType) => mediaType.toLowerCase()) } }).formData();
};

// node_modules/hono/dist/utils/body.js
var MAX_NESTED_OBJECTS = 1e4;
var isRawRequest = (request) => "headers" in request;
var parseBody = async (request, options = /* @__PURE__ */ Object.create(null)) => {
  const { all = false, dot = false } = options;
  const mediaType = (isRawRequest(request) ? request.headers : request.raw.headers).get("Content-Type")?.split(";")[0].trim().toLowerCase();
  if (mediaType === "multipart/form-data" || mediaType === "application/x-www-form-urlencoded") return parseFormData(request, {
    all,
    dot
  });
  return {};
};
async function parseFormData(request, options) {
  if (!isRawRequest(request) && request.bodyCache.formData) return convertFormDataToBodyData(await request.bodyCache.formData, options);
  const headers = isRawRequest(request) ? request.headers : request.raw.headers;
  const arrayBuffer = await request.arrayBuffer();
  const formDataPromise = bufferToFormData(arrayBuffer, headers.get("Content-Type") || "");
  if (!isRawRequest(request)) request.bodyCache.formData = formDataPromise;
  const formData = await formDataPromise;
  if (formData) return convertFormDataToBodyData(formData, options);
  return {};
}
function convertFormDataToBodyData(formData, options) {
  const form = /* @__PURE__ */ Object.create(null);
  const nestingState = { count: 0 };
  formData.forEach((value, key) => {
    if (!(options.all || key.endsWith("[]"))) form[key] = value;
    else handleParsingAllValues(form, key, value);
  });
  if (options.dot) Object.entries(form).forEach(([key, value]) => {
    if (key.includes(".")) {
      handleParsingNestedValues(form, key, value, nestingState);
      delete form[key];
    }
  });
  return form;
}
var handleParsingAllValues = (form, key, value) => {
  if (form[key] !== void 0) {
    if (Array.isArray(form[key])) form[key].push(value);
    else form[key] = [form[key], value];
  } else if (!key.endsWith("[]")) form[key] = value;
  else form[key] = [value];
};
var handleParsingNestedValues = (form, key, value, state) => {
  if (/(?:^|\.)(?:__proto__|constructor\.prototype)\./.test(key)) return;
  let nestedForm = form;
  const keys = key.split(".", 34);
  if (keys.length > 33) throwNestingLimitExceeded();
  keys.forEach((key2, index) => {
    if (index === keys.length - 1) nestedForm[key2] = value;
    else {
      if (!nestedForm[key2] || typeof nestedForm[key2] !== "object" || Array.isArray(nestedForm[key2]) || nestedForm[key2] instanceof File) {
        if (state.count++ >= MAX_NESTED_OBJECTS) throwNestingLimitExceeded();
        nestedForm[key2] = /* @__PURE__ */ Object.create(null);
      }
      nestedForm = nestedForm[key2];
    }
  });
};
var throwNestingLimitExceeded = () => {
  throw new Error("Nesting limit exceeded");
};

// node_modules/hono/dist/utils/url.js
var splitPath = (path2) => {
  const paths = path2.split("/");
  if (paths[0] === "") paths.shift();
  return paths;
};
var splitRoutingPath = (routePath2) => {
  const { groups, path: path2 } = extractGroupsFromPath(routePath2);
  const paths = splitPath(path2);
  return replaceGroupMarks(paths, groups);
};
var extractGroupsFromPath = (path2) => {
  const groups = [];
  path2 = path2.replace(/\{[^}]+\}/g, (match2, index) => {
    const mark = `@${index}`;
    groups.push([mark, match2]);
    return mark;
  });
  return {
    groups,
    path: path2
  };
};
var replaceGroupMarks = (paths, groups) => {
  for (let i = groups.length - 1; i >= 0; i--) {
    const [mark] = groups[i];
    for (let j = paths.length - 1; j >= 0; j--) if (paths[j].includes(mark)) {
      paths[j] = paths[j].replace(mark, groups[i][1]);
      break;
    }
  }
  return paths;
};
var patternCache = {};
var getPattern = (label, next) => {
  if (label === "*") return "*";
  const match2 = label.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
  if (match2) {
    const cacheKey = `${label}#${next}`;
    if (!patternCache[cacheKey]) {
      if (match2[2]) patternCache[cacheKey] = next && next[0] !== ":" && next[0] !== "*" ? [
        cacheKey,
        match2[1],
        new RegExp(`^(?:${match2[2]})(?=/${next})`)
      ] : [
        label,
        match2[1],
        new RegExp(`^(?:${match2[2]})$`)
      ];
      else patternCache[cacheKey] = [
        label,
        match2[1],
        true
      ];
    }
    return patternCache[cacheKey];
  }
  return null;
};
var tryDecode = (str, decoder) => {
  try {
    return decoder(str);
  } catch {
    return str.replace(/(?:%[0-9A-Fa-f]{2})+/g, (match2) => {
      try {
        return decoder(match2);
      } catch {
        return match2;
      }
    });
  }
};
var decodeURIWithPreservedPercent = (value) => decodeURI(value.includes("%25") ? value.replace(/%25/g, "%2525") : value);
var getPath = (request) => {
  const url = request.url;
  const start = url.charCodeAt(0) === 47 ? 0 : url.indexOf("/", url.indexOf(":") + 4);
  let i = start;
  for (; i < url.length; i++) {
    const charCode = url.charCodeAt(i);
    if (charCode === 37) {
      const queryIndex = url.indexOf("?", i);
      const hashIndex = url.indexOf("#", i);
      const end = queryIndex === -1 ? hashIndex === -1 ? void 0 : hashIndex : hashIndex === -1 ? queryIndex : Math.min(queryIndex, hashIndex);
      const path2 = url.slice(start, end);
      const decoded = tryDecode(path2, decodeURIWithPreservedPercent);
      if (/%(?![0-9A-Fa-f]{2})/.test(path2)) {
        const rewritten = new URL("http://localhost");
        rewritten.pathname = decoded.replace(/[\\\t\n\r]/g, encodeURIComponent);
        if (tryDecode(rewritten.pathname, decodeURIWithPreservedPercent) !== decoded) return tryDecode(path2.replace(/%(?![0-9A-Fa-f]{2})/g, "%25"), decodeURIWithPreservedPercent);
      }
      return decoded;
    } else if (charCode === 63 || charCode === 35) break;
  }
  return url.slice(start, i);
};
var getPathNoStrict = (request) => {
  const result = getPath(request);
  return result.length > 1 && result.at(-1) === "/" ? result.slice(0, -1) : result;
};
var mergePath = (base, sub, ...rest) => {
  if (rest.length) sub = mergePath(sub, ...rest);
  return `${base?.[0] === "/" ? "" : "/"}${base}${sub === "/" ? "" : `${base?.at(-1) === "/" ? "" : "/"}${sub?.[0] === "/" ? sub.slice(1) : sub}`}`;
};
var checkOptionalParameter = (path2) => {
  if (path2.charCodeAt(path2.length - 1) !== 63 || !path2.includes(":")) return null;
  const segments = path2.split("/");
  const results = [];
  let basePath = "";
  segments.forEach((segment) => {
    if (segment !== "" && !/\:/.test(segment)) basePath += "/" + segment;
    else if (/\:/.test(segment)) {
      if (segment.charCodeAt(segment.length - 1) === 63) {
        if (results.length === 0 && basePath === "") results.push("/");
        else results.push(basePath);
        const optionalSegment = segment.slice(0, -1);
        basePath += "/" + optionalSegment;
        results.push(basePath);
      } else basePath += "/" + segment;
    }
  });
  return results.filter((v, i, a) => a.indexOf(v) === i);
};
var tryDecodeURIComponent = (str) => str.indexOf("%") !== -1 ? tryDecode(str, decodeURIComponent_) : str;
var _decodeURI = (value) => {
  if (value.indexOf("+") !== -1) value = value.replace(/\+/g, " ");
  return tryDecodeURIComponent(value);
};
var _getQueryParam = (url, key, multiple) => {
  const hashIndex = url.indexOf("#", 8);
  if (hashIndex !== -1) url = url.slice(0, hashIndex);
  let encoded;
  if (!multiple && key && !/[%+&=]/.test(key)) {
    const queryIndex = url.indexOf("?", 8);
    let keyIndex2 = queryIndex;
    if (keyIndex2 === -1) return;
    if (!url.startsWith(key, keyIndex2 + 1)) keyIndex2 = url.indexOf(`&${key}`, keyIndex2 + 1);
    while (keyIndex2 !== -1) {
      const trailingKeyCode = url.charCodeAt(keyIndex2 + key.length + 1);
      if (trailingKeyCode === 61 || trailingKeyCode === 38 || isNaN(trailingKeyCode)) {
        if (keyIndex2 > queryIndex && /(?:^|&)[^=&]*[%+]/.test(url.slice(queryIndex + 1, keyIndex2))) break;
        if (trailingKeyCode === 61) {
          const valueIndex = keyIndex2 + key.length + 2;
          const endIndex = url.indexOf("&", valueIndex);
          return _decodeURI(url.slice(valueIndex, endIndex === -1 ? void 0 : endIndex));
        }
        return "";
      }
      keyIndex2 = url.indexOf(`&${key}`, keyIndex2 + 1);
    }
    encoded = /[%+]/.test(url);
    if (!encoded) return;
  }
  const results = /* @__PURE__ */ Object.create(null);
  encoded ??= /[%+]/.test(url);
  let keyIndex = url.indexOf("?", 8);
  while (keyIndex !== -1) {
    const nextKeyIndex = url.indexOf("&", keyIndex + 1);
    let valueIndex = url.indexOf("=", keyIndex);
    if (valueIndex > nextKeyIndex && nextKeyIndex !== -1) valueIndex = -1;
    let name = url.slice(keyIndex + 1, valueIndex === -1 ? nextKeyIndex === -1 ? void 0 : nextKeyIndex : valueIndex);
    if (encoded) name = _decodeURI(name);
    keyIndex = nextKeyIndex;
    if (name === "") continue;
    let value;
    if (valueIndex === -1) value = "";
    else {
      value = url.slice(valueIndex + 1, nextKeyIndex === -1 ? void 0 : nextKeyIndex);
      if (encoded) value = _decodeURI(value);
    }
    if (multiple) {
      if (!(results[name] && Array.isArray(results[name]))) results[name] = [];
      results[name].push(value);
    } else results[name] ??= value;
  }
  return key ? results[key] : results;
};
var getQueryParam = _getQueryParam;
var getQueryParams = (url, key) => {
  return _getQueryParam(url, key, true);
};
var decodeURIComponent_ = decodeURIComponent;

// node_modules/hono/dist/request.js
var HonoRequest = class {
  /**
  * `.raw` can get the raw Request object.
  *
  * @see {@link https://hono.dev/docs/api/request#raw}
  *
  * @example
  * ```ts
  * // For Cloudflare Workers
  * app.post('/', async (c) => {
  *   const metadata = c.req.raw.cf?.hostMetadata?
  *   ...
  * })
  * ```
  */
  raw;
  #validatedData;
  #matchResult;
  routeIndex = 0;
  /**
  * `.path` can get the pathname of the request.
  *
  * @see {@link https://hono.dev/docs/api/request#path}
  *
  * @example
  * ```ts
  * app.get('/about/me', (c) => {
  *   const pathname = c.req.path // `/about/me`
  * })
  * ```
  */
  path;
  bodyCache = {};
  constructor(request, path2 = "/", matchResult = [[]]) {
    this.raw = request;
    this.path = path2;
    this.#matchResult = matchResult;
  }
  param(key) {
    return key ? this.#getDecodedParam(key) : this.#getAllDecodedParams();
  }
  #getDecodedParam(key) {
    const paramKey = this.#matchResult[0][this.routeIndex]?.[1][key];
    const param = this.#getParamValue(paramKey);
    return param && tryDecodeURIComponent(param);
  }
  #getAllDecodedParams() {
    const decoded = {};
    const keys = Object.keys(this.#matchResult[0][this.routeIndex]?.[1] ?? {});
    for (const key of keys) {
      const value = this.#getParamValue(this.#matchResult[0][this.routeIndex][1][key]);
      if (value !== void 0) decoded[key] = tryDecodeURIComponent(value);
    }
    return decoded;
  }
  #getParamValue(paramKey) {
    return this.#matchResult[1] ? this.#matchResult[1][paramKey] : paramKey;
  }
  query(key) {
    return getQueryParam(this.url, key);
  }
  queries(key) {
    return getQueryParams(this.url, key);
  }
  header(name) {
    if (name) return this.raw.headers.get(name) ?? void 0;
    const headerData = /* @__PURE__ */ Object.create(null);
    this.raw.headers.forEach((value, key) => {
      headerData[key] = value;
    });
    return headerData;
  }
  async parseBody(options) {
    return parseBody(this, options);
  }
  #cachedBody = (key) => {
    const { bodyCache, raw: raw2 } = this;
    const cachedBody = bodyCache[key];
    if (cachedBody) return cachedBody;
    for (const anyCachedKey in bodyCache) return bodyCache[anyCachedKey].then((body) => {
      if (anyCachedKey === "json") body = JSON.stringify(body);
      const contentType = anyCachedKey === "formData" ? void 0 : raw2.headers.get("content-type");
      return new Response(body, { headers: contentType ? { "Content-Type": contentType } : void 0 })[key]();
    });
    return bodyCache[key] = raw2[key]();
  };
  /**
  * `.json()` can parse Request body of type `application/json`
  *
  * @see {@link https://hono.dev/docs/api/request#json}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.json()
  * })
  * ```
  */
  json() {
    return this.#cachedBody("text").then((text) => JSON.parse(text));
  }
  /**
  * `.text()` can parse Request body of type `text/plain`
  *
  * @see {@link https://hono.dev/docs/api/request#text}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.text()
  * })
  * ```
  */
  text() {
    return this.#cachedBody("text");
  }
  /**
  * `.arrayBuffer()` parse Request body as an `ArrayBuffer`
  *
  * @see {@link https://hono.dev/docs/api/request#arraybuffer}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.arrayBuffer()
  * })
  * ```
  */
  arrayBuffer() {
    return this.#cachedBody("arrayBuffer");
  }
  /**
  * `.bytes()` parses the request body as a `Uint8Array`.
  *
  * @see {@link https://hono.dev/docs/api/request#bytes}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.bytes()
  * })
  * ```
  */
  bytes() {
    return this.#cachedBody("arrayBuffer").then((buffer) => new Uint8Array(buffer));
  }
  /**
  * Parses the request body as a `Blob`.
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.blob();
  * });
  * ```
  * @see https://hono.dev/docs/api/request#blob
  */
  blob() {
    return this.#cachedBody("blob");
  }
  /**
  * Parses the request body as `FormData`.
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.formData();
  * });
  * ```
  * @see https://hono.dev/docs/api/request#formdata
  */
  formData() {
    return this.#cachedBody("formData");
  }
  /**
  * Adds validated data to the request.
  *
  * @param target - The target of the validation.
  * @param data - The validated data to add.
  */
  addValidatedData(target, data) {
    (this.#validatedData ??= {})[target] = data;
  }
  valid(target) {
    return this.#validatedData?.[target];
  }
  /**
  * `.url` can get the request url strings.
  *
  * @see {@link https://hono.dev/docs/api/request#url}
  *
  * @example
  * ```ts
  * app.get('/about/me', (c) => {
  *   const url = c.req.url // `http://localhost:8787/about/me`
  *   ...
  * })
  * ```
  */
  get url() {
    return this.raw.url;
  }
  /**
  * `.method` can get the method name of the request.
  *
  * @see {@link https://hono.dev/docs/api/request#method}
  *
  * @example
  * ```ts
  * app.get('/about/me', (c) => {
  *   const method = c.req.method // `GET`
  * })
  * ```
  */
  get method() {
    return this.raw.method;
  }
  get [GET_MATCH_RESULT]() {
    return this.#matchResult;
  }
  /**
  * `.matchedRoutes` can return a matched route in the handler
  *
  * @deprecated
  *
  * Use matchedRoutes helper defined in "hono/route" instead.
  *
  * @see {@link https://hono.dev/docs/api/request#matchedroutes}
  *
  * @example
  * ```ts
  * app.use('*', async function logger(c, next) {
  *   await next()
  *   c.req.matchedRoutes.forEach(({ handler, method, path }, i) => {
  *     const name = handler.name || (handler.length < 2 ? '[handler]' : '[middleware]')
  *     console.log(
  *       method,
  *       ' ',
  *       path,
  *       ' '.repeat(Math.max(10 - path.length, 0)),
  *       name,
  *       i === c.req.routeIndex ? '<- respond from here' : ''
  *     )
  *   })
  * })
  * ```
  */
  get matchedRoutes() {
    return this.#matchResult[0].map(([[, route]]) => route);
  }
  /**
  * `.routePath` can retrieve the path registered within the handler
  *
  * @deprecated
  *
  * Use routePath helper defined in "hono/route" instead.
  *
  * @see {@link https://hono.dev/docs/api/request#routepath}
  *
  * @example
  * ```ts
  * app.get('/posts/:id', (c) => {
  *   return c.json({ path: c.req.routePath })
  * })
  * ```
  */
  get routePath() {
    return this.#matchResult[0].map(([[, route]]) => route)[this.routeIndex].path;
  }
};

// node_modules/hono/dist/utils/html.js
var HtmlEscapedCallbackPhase = {
  Stringify: 1,
  BeforeStream: 2,
  Stream: 3
};
var raw = (value, callbacks) => {
  const escapedString = new String(value);
  escapedString.isEscaped = true;
  escapedString.callbacks = callbacks;
  return escapedString;
};
var resolveCallback = async (str, phase, preserveCallbacks, context, buffer) => {
  if (typeof str === "object" && !(str instanceof String)) {
    if (!(str instanceof Promise)) str = str.toString();
    if (str instanceof Promise) str = await str;
  }
  const callbacks = str.callbacks;
  if (!callbacks?.length) return Promise.resolve(str);
  if (buffer) buffer[0] += str;
  else buffer = [str];
  const resStr = Promise.all(callbacks.map((c) => c({
    phase,
    buffer,
    context
  }))).then((res) => Promise.all(res.filter(Boolean).map((str2) => resolveCallback(str2, phase, false, context, buffer))).then(() => buffer[0]));
  if (preserveCallbacks) return raw(await resStr, callbacks);
  else return resStr;
};

// node_modules/hono/dist/context.js
var TEXT_PLAIN = "text/plain; charset=UTF-8";
var setDefaultContentType = (contentType, headers) => {
  return {
    "Content-Type": contentType,
    ...headers
  };
};
var createResponseInstance = (body, init) => new Response(body, init);
var Context = class {
  #rawRequest;
  #req;
  /**
  * `.env` can get bindings (environment variables, secrets, KV namespaces, D1 database, R2 bucket etc.) in Cloudflare Workers.
  *
  * @see {@link https://hono.dev/docs/api/context#env}
  *
  * @example
  * ```ts
  * // Environment object for Cloudflare Workers
  * app.get('*', async c => {
  *   const counter = c.env.COUNTER
  * })
  * ```
  */
  env = {};
  #var;
  finalized = false;
  /**
  * `.error` can get the error object from the middleware if the Handler throws an error.
  *
  * @see {@link https://hono.dev/docs/api/context#error}
  *
  * @example
  * ```ts
  * app.use('*', async (c, next) => {
  *   await next()
  *   if (c.error) {
  *     // do something...
  *   }
  * })
  * ```
  */
  error;
  #status;
  #executionCtx;
  #res;
  #layout;
  #renderer;
  #notFoundHandler;
  #preparedHeaders;
  #matchResult;
  #path;
  /**
  * Creates an instance of the Context class.
  *
  * @param req - The Request object.
  * @param options - Optional configuration options for the context.
  */
  constructor(req, options) {
    this.#rawRequest = req;
    if (options) {
      this.#executionCtx = options.executionCtx;
      this.env = options.env;
      this.#notFoundHandler = options.notFoundHandler;
      this.#path = options.path;
      this.#matchResult = options.matchResult;
    }
  }
  /**
  * `.req` is the instance of {@link HonoRequest}.
  */
  get req() {
    this.#req ??= new HonoRequest(this.#rawRequest, this.#path, this.#matchResult);
    return this.#req;
  }
  /**
  * @see {@link https://hono.dev/docs/api/context#event}
  * The FetchEvent associated with the current request.
  *
  * @throws Will throw an error if the context does not have a FetchEvent.
  */
  get event() {
    if (this.#executionCtx && "respondWith" in this.#executionCtx) return this.#executionCtx;
    else throw Error("This context has no FetchEvent");
  }
  /**
  * @see {@link https://hono.dev/docs/api/context#executionctx}
  * The ExecutionContext associated with the current request.
  *
  * @throws Will throw an error if the context does not have an ExecutionContext.
  */
  get executionCtx() {
    if (this.#executionCtx) return this.#executionCtx;
    else throw Error("This context has no ExecutionContext");
  }
  /**
  * @see {@link https://hono.dev/docs/api/context#res}
  * The Response object for the current request.
  */
  get res() {
    return this.#res ||= createResponseInstance(null, { headers: this.#preparedHeaders ??= new Headers() });
  }
  /**
  * Sets the Response object for the current request.
  *
  * @param _res - The Response object to set.
  */
  set res(_res) {
    if (this.#res && _res) {
      _res = createResponseInstance(_res.body, _res);
      for (const [k, v] of this.#res.headers.entries()) {
        if (k === "content-type") continue;
        if (k === "set-cookie") {
          const cookies = this.#res.headers.getSetCookie();
          _res.headers.delete("set-cookie");
          for (const cookie of cookies) _res.headers.append("set-cookie", cookie);
        } else _res.headers.set(k, v);
      }
    }
    this.#res = _res;
    this.finalized = true;
  }
  /**
  * `.render()` can create a response within a layout.
  *
  * @see {@link https://hono.dev/docs/api/context#render-setrenderer}
  *
  * @example
  * ```ts
  * app.get('/', (c) => {
  *   return c.render('Hello!')
  * })
  * ```
  */
  render = (...args) => {
    this.#renderer ??= (content) => this.html(content);
    return this.#renderer(...args);
  };
  /**
  * Sets the layout for the response.
  *
  * @param layout - The layout to set.
  * @returns The layout function.
  */
  setLayout = (layout) => this.#layout = layout;
  /**
  * Gets the current layout for the response.
  *
  * @returns The current layout function.
  */
  getLayout = () => this.#layout;
  /**
  * `.setRenderer()` can set the layout in the custom middleware.
  *
  * @see {@link https://hono.dev/docs/api/context#render-setrenderer}
  *
  * @example
  * ```tsx
  * app.use('*', async (c, next) => {
  *   c.setRenderer((content) => {
  *     return c.html(
  *       <html>
  *         <body>
  *           <p>{content}</p>
  *         </body>
  *       </html>
  *     )
  *   })
  *   await next()
  * })
  * ```
  */
  setRenderer = (renderer) => {
    this.#renderer = renderer;
  };
  /**
  * `.header()` can set headers.
  *
  * @see {@link https://hono.dev/docs/api/context#header}
  *
  * @example
  * ```ts
  * app.get('/welcome', (c) => {
  *   // Set headers
  *   c.header('X-Message', 'Hello!')
  *   c.header('Content-Type', 'text/plain')
  *
  *   // Append multiple headers using the append option (e.g. Vary)
  *   c.header('Vary', 'Accept-Encoding', { append: true })
  *   c.header('Vary', 'User-Agent', { append: true })
  *
  *   return c.body('Thank you for coming')
  * })
  * ```
  */
  header = (name, value, options) => {
    if (this.finalized && !this.#res.bodyUsed) this.#res = createResponseInstance(this.#res.body, this.#res);
    const headers = this.#res ? this.#res.headers : this.#preparedHeaders ??= new Headers();
    if (value === void 0) headers.delete(name);
    else if (options?.append) headers.append(name, value);
    else headers.set(name, value);
  };
  status = (status) => {
    this.#status = status;
  };
  /**
  * `.set()` can set the value specified by the key.
  *
  * @see {@link https://hono.dev/docs/api/context#set-get}
  *
  * @example
  * ```ts
  * app.use('*', async (c, next) => {
  *   c.set('message', 'Hono is hot!!')
  *   await next()
  * })
  * ```
  */
  set = (key, value) => {
    this.#var ??= /* @__PURE__ */ new Map();
    this.#var.set(key, value);
  };
  /**
  * `.get()` can use the value specified by the key.
  *
  * @see {@link https://hono.dev/docs/api/context#set-get}
  *
  * @example
  * ```ts
  * app.get('/', (c) => {
  *   const message = c.get('message')
  *   return c.text(`The message is "${message}"`)
  * })
  * ```
  */
  get = (key) => {
    return this.#var ? this.#var.get(key) : void 0;
  };
  /**
  * `.var` can access the value of a variable.
  *
  * @see {@link https://hono.dev/docs/api/context#var}
  *
  * @example
  * ```ts
  * const result = c.var.client.oneMethod()
  * ```
  */
  get var() {
    if (!this.#var) return {};
    return Object.fromEntries(this.#var);
  }
  #newResponse(data, arg, headers) {
    let responseHeaders = this.#res ? new Headers(this.#res.headers) : this.#preparedHeaders;
    if (typeof arg === "object" && arg.headers) {
      responseHeaders ??= new Headers();
      for (const [key, value] of new Headers(arg.headers)) if (key === "set-cookie") responseHeaders.append(key, value);
      else responseHeaders.set(key, value);
    }
    if (headers) {
      if (!responseHeaders) {
        let count = 0;
        for (const k in headers) if (++count > 1 || typeof headers[k] !== "string") {
          responseHeaders = new Headers();
          break;
        }
      }
      if (responseHeaders) for (const k in headers) {
        const v = headers[k];
        if (typeof v === "string") responseHeaders.set(k, v);
        else {
          responseHeaders.delete(k);
          for (const v2 of v) responseHeaders.append(k, v2);
        }
      }
    }
    const status = typeof arg === "number" ? arg : arg?.status ?? this.#status;
    return createResponseInstance(data, {
      status,
      headers: responseHeaders ?? headers
    });
  }
  newResponse = (...args) => this.#newResponse(...args);
  /**
  * `.body()` can return the HTTP response.
  * You can set headers with `.header()` and set HTTP status code with `.status`.
  * This can also be set in `.text()`, `.json()` and so on.
  *
  * @see {@link https://hono.dev/docs/api/context#body}
  *
  * @example
  * ```ts
  * app.get('/welcome', (c) => {
  *   // Set headers
  *   c.header('X-Message', 'Hello!')
  *   c.header('Content-Type', 'text/plain')
  *   // Set HTTP status code
  *   c.status(201)
  *
  *   // Return the response body
  *   return c.body('Thank you for coming')
  * })
  * ```
  */
  body = (data, arg, headers) => this.#newResponse(data, arg, headers);
  /**
  * `.text()` can render text as `Content-Type:text/plain`.
  *
  * @see {@link https://hono.dev/docs/api/context#text}
  *
  * @example
  * ```ts
  * app.get('/say', (c) => {
  *   return c.text('Hello!')
  * })
  * ```
  */
  text = (text, arg, headers) => {
    return !this.#preparedHeaders && !this.#status && !arg && !headers && !this.finalized ? new Response(text) : this.#newResponse(text, arg, setDefaultContentType(TEXT_PLAIN, headers));
  };
  /**
  * `.json()` can render JSON as `Content-Type:application/json`.
  *
  * @see {@link https://hono.dev/docs/api/context#json}
  *
  * @example
  * ```ts
  * app.get('/api', (c) => {
  *   return c.json({ message: 'Hello!' })
  * })
  * ```
  */
  json = (object, arg, headers) => {
    return this.#newResponse(JSON.stringify(object), arg, setDefaultContentType("application/json", headers));
  };
  html = (html, arg, headers) => {
    const res = (html2) => this.#newResponse(html2, arg, setDefaultContentType("text/html; charset=UTF-8", headers));
    return typeof html === "object" ? resolveCallback(html, HtmlEscapedCallbackPhase.Stringify, false, {}).then(res) : res(html);
  };
  /**
  * `.redirect()` can Redirect, default status code is 302.
  *
  * @see {@link https://hono.dev/docs/api/context#redirect}
  *
  * @example
  * ```ts
  * app.get('/redirect', (c) => {
  *   return c.redirect('/')
  * })
  * app.get('/redirect-permanently', (c) => {
  *   return c.redirect('/', 301)
  * })
  * ```
  */
  redirect = (location, status) => {
    const locationString = String(location);
    this.header("Location", !/[^\x00-\xFF]/.test(locationString) ? locationString : encodeURI(locationString));
    return this.newResponse(null, status ?? 302);
  };
  /**
  * `.notFound()` can return the Not Found Response.
  *
  * @see {@link https://hono.dev/docs/api/context#notfound}
  *
  * @example
  * ```ts
  * app.get('/notfound', (c) => {
  *   return c.notFound()
  * })
  * ```
  */
  notFound = () => {
    this.#notFoundHandler ??= () => createResponseInstance();
    return this.#notFoundHandler(this);
  };
};

// node_modules/hono/dist/compose.js
var compose = (middleware, onError, onNotFound) => {
  return (context, next) => {
    let index = -1;
    return dispatch(0);
    async function dispatch(i) {
      if (i <= index) throw new Error("next() called multiple times");
      index = i;
      let res;
      let isError = false;
      let handler;
      if (middleware[i]) {
        handler = middleware[i][0][0];
        context.req.routeIndex = i;
      } else handler = i === middleware.length && next || void 0;
      if (handler) try {
        res = await handler(context, () => dispatch(i + 1));
      } catch (err) {
        if (err instanceof Error && onError) {
          context.error = err;
          res = await onError(err, context);
          isError = true;
        } else throw err;
      }
      else if (context.finalized === false && onNotFound) res = await onNotFound(context);
      if (res && (context.finalized === false || isError)) context.res = res;
      return context;
    }
  };
};

// node_modules/hono/dist/helper/route/index.js
var matchedRoutes = (c) => c.req[GET_MATCH_RESULT][0].map(([[, route]]) => route);
var routePath = (c, index) => matchedRoutes(c).at(index ?? c.req.routeIndex)?.path ?? "";

// node_modules/hono/dist/router.js
var METHODS = [
  "get",
  "post",
  "put",
  "delete",
  "options",
  "patch",
  "query"
];
var MESSAGE_MATCHER_IS_ALREADY_BUILT = "Can not add a route since the matcher is already built.";
var UnsupportedPathError = class extends Error {
};

// node_modules/hono/dist/utils/constants.js
var COMPOSED_HANDLER = "__COMPOSED_HANDLER";

// node_modules/hono/dist/utils/mount.js
var countTrailingSlashes = (path2) => {
  let index = path2.length;
  while (index > 0 && path2.charCodeAt(index - 1) === 47) index--;
  return path2.length - index;
};
var getPathPrefixLength = (c, pathPrefix, routePath2) => {
  if (!/[:*]/.test(pathPrefix)) return pathPrefix.length;
  const path2 = c.req.path;
  const matchResult = c.req[GET_MATCH_RESULT];
  const paramNames = /* @__PURE__ */ new Set();
  let length = 0;
  for (const part of splitRoutingPath(pathPrefix)) {
    if (part[0] === ":" && part.endsWith("}?")) throw new Error(`mount(): Optional regular expression parameters are not supported in "${routePath2}".`);
    const pattern = getPattern(part);
    if (pattern && pattern !== "*") {
      const name = pattern[1];
      if (paramNames.has(name)) throw new Error(`mount(): Duplicate path parameter "${name}" in "${routePath2}".`);
      paramNames.add(name);
    }
    if (pattern && pattern !== "*" && pattern[2] !== true) {
      const value = matchResult.length === 2 ? matchResult[1][matchResult[0][c.req.routeIndex][1][pattern[1]]] : matchResult[0][c.req.routeIndex][1][pattern[1]];
      length += value.length + 1;
    } else if (pattern || part.endsWith("*")) {
      const end = path2.indexOf("/", length + 1);
      length = end === -1 ? path2.length : end;
    } else length += part.length + 1;
  }
  return length;
};
var createMountedRequest = (c, pathPrefix, routePath2) => {
  if (/[^/]\*$/.test(routePath2)) throw new Error(`mount(): Wildcard must follow "/" in "${routePath2}".`);
  const prefixLength = getPathPrefixLength(c, pathPrefix, routePath2);
  const path2 = c.req.path.slice(prefixLength) || "/";
  if (prefixLength > c.req.path.length || path2[0] !== "/" || /\/(?:\.|%2e){1,2}(?:\/|$)/i.test(path2)) throw new HTTPException(400, { message: "Invalid mounted path" });
  const rawUrl = c.req.raw.url;
  if (/^[^/?#]*\/\/[^/?#\\]*[?#\\]/.test(rawUrl)) throw new HTTPException(400, { message: "Invalid mounted path" });
  const rawPathEnd = rawUrl.search(/[?#]/);
  const rawTrailingSlashes = countTrailingSlashes(rawPathEnd === -1 ? rawUrl : rawUrl.slice(0, rawPathEnd));
  if (rawTrailingSlashes > 1 && countTrailingSlashes(c.req.path) === rawTrailingSlashes - 1) throw new HTTPException(400, { message: "Invalid mounted path" });
  const url = new URL(rawUrl);
  url.pathname = path2.replace(/[\\\t\n\r]/g, encodeURIComponent);
  if (path2.includes("%")) {
    let decoded;
    try {
      decoded = decodeURI(path2);
    } catch {
    }
    if (decoded === void 0) {
      if (tryDecode(url.pathname, (value) => decodeURI(value.replace(/%25/g, "%2525"))) !== path2) throw new HTTPException(400, { message: "Invalid mounted path" });
    }
  }
  return new Request(url, c.req.raw);
};

// node_modules/hono/dist/hono-base.js
var notFoundHandler = (c) => {
  return c.text("404 Not Found", 404);
};
var errorHandler = (err, c) => {
  if ("getResponse" in err) {
    const res = err.getResponse();
    return c.newResponse(res.body, res);
  }
  console.error(err);
  return c.text("Internal Server Error", 500);
};
var Hono = class Hono2 {
  get;
  post;
  put;
  delete;
  options;
  patch;
  query;
  all;
  on;
  use;
  router;
  getPath;
  _basePath = "/";
  #path = "/";
  routes = [];
  constructor(options = {}) {
    [...METHODS, "all"].forEach((method) => {
      this[method] = (args1, ...args) => {
        const methodName = method.toUpperCase();
        if (typeof args1 === "string") this.#path = args1;
        else this.#addRoute(methodName, this.#path, args1);
        args.forEach((handler) => {
          this.#addRoute(methodName, this.#path, handler);
        });
        return this;
      };
    });
    this.on = (method, path2, ...handlers) => {
      for (const p of [path2].flat()) {
        this.#path = p;
        for (const m of [method].flat()) {
          const methodName = m.toUpperCase();
          for (const handler of handlers) this.#addRoute(methodName, this.#path, handler);
        }
      }
      return this;
    };
    this.use = (arg1, ...handlers) => {
      if (typeof arg1 === "string") this.#path = arg1;
      else {
        this.#path = "*";
        handlers.unshift(arg1);
      }
      handlers.forEach((handler) => {
        this.#addRoute("ALL", this.#path, handler);
      });
      return this;
    };
    const { strict, ...optionsWithoutStrict } = options;
    Object.assign(this, optionsWithoutStrict);
    this.getPath = strict ?? true ? options.getPath ?? getPath : getPathNoStrict;
  }
  #clone() {
    const clone = new Hono2({
      router: this.router,
      getPath: this.getPath
    });
    clone.errorHandler = this.errorHandler;
    clone.#notFoundHandler = this.#notFoundHandler;
    clone.routes = this.routes;
    return clone;
  }
  #notFoundHandler = notFoundHandler;
  errorHandler = errorHandler;
  /**
  * `.route()` allows grouping other Hono instance in routes.
  *
  * @see {@link https://hono.dev/docs/api/routing#grouping}
  *
  * @param {string} path - base Path
  * @param {Hono} app - other Hono instance
  * @returns {Hono} routed Hono instance
  *
  * @example
  * ```ts
  * const app = new Hono()
  * const app2 = new Hono()
  *
  * app2.get("/user", (c) => c.text("user"))
  * app.route("/api", app2) // GET /api/user
  * ```
  */
  route(path2, app2) {
    const subApp = this.basePath(path2);
    app2.routes.map((r) => {
      let handler;
      if (app2.errorHandler === errorHandler) handler = r.handler;
      else {
        handler = async (c, next) => (await compose([], app2.errorHandler)(c, () => r.handler(c, next))).res;
        handler[COMPOSED_HANDLER] = r.handler;
      }
      subApp.#addRoute(r.method, r.path, handler, r.basePath);
    });
    return this;
  }
  /**
  * `.basePath()` allows base paths to be specified.
  *
  * @see {@link https://hono.dev/docs/api/routing#base-path}
  *
  * @param {string} path - base Path
  * @returns {Hono} changed Hono instance
  *
  * @example
  * ```ts
  * const api = new Hono().basePath('/api')
  * ```
  */
  basePath(path2) {
    const subApp = this.#clone();
    subApp._basePath = mergePath(this._basePath, path2);
    return subApp;
  }
  /**
  * `.onError()` handles an error and returns a customized Response.
  *
  * @see {@link https://hono.dev/docs/api/hono#error-handling}
  *
  * @param {ErrorHandler} handler - request Handler for error
  * @returns {Hono} changed Hono instance
  *
  * @example
  * ```ts
  * app.onError((err, c) => {
  *   console.error(`${err}`)
  *   return c.text('Custom Error Message', 500)
  * })
  * ```
  */
  onError = (handler) => {
    this.errorHandler = handler;
    return this;
  };
  /**
  * `.notFound()` allows you to customize a Not Found Response.
  *
  * @see {@link https://hono.dev/docs/api/hono#not-found}
  *
  * @param {NotFoundHandler} handler - request handler for not-found
  * @returns {Hono} changed Hono instance
  *
  * @example
  * ```ts
  * app.notFound((c) => {
  *   return c.text('Custom 404 Message', 404)
  * })
  * ```
  */
  notFound = (handler) => {
    this.#notFoundHandler = handler;
    return this;
  };
  /**
  * `.mount()` allows you to mount applications built with other frameworks into your Hono application.
  *
  * @deprecated Use `mount()` from `hono/mount` instead. `.mount()` will be removed in v5.
  *
  * @see {@link https://hono.dev/docs/api/hono#mount}
  *
  * @param {string} path - base Path
  * @param {Function} applicationHandler - other Request Handler
  * @param {MountOptions} [options] - options of `.mount()`
  * @returns {Hono} mounted Hono instance
  * @throws {Error} If automatic request rewriting encounters duplicate path parameter names or an optional regular expression parameter.
  * @throws {HTTPException} With status 400 if automatic request rewriting cannot safely preserve the routed path.
  *
  * @example
  * ```ts
  * import { Router as IttyRouter } from 'itty-router'
  * import { Hono } from 'hono'
  * // Create itty-router application
  * const ittyRouter = IttyRouter()
  * // GET /itty-router/hello
  * ittyRouter.get('/hello', () => new Response('Hello from itty-router'))
  *
  * const app = new Hono()
  * app.mount('/itty-router', ittyRouter.handle)
  * ```
  *
  * @example
  * ```ts
  * const app = new Hono()
  * // Send the request to another application without modification.
  * app.mount('/app', anotherApp, {
  *   replaceRequest: (req) => req,
  * })
  * ```
  */
  mount(path2, applicationHandler, options) {
    let replaceRequest;
    let optionHandler;
    if (options) {
      if (typeof options === "function") optionHandler = options;
      else {
        optionHandler = options.optionHandler;
        if (options.replaceRequest === false) replaceRequest = (request) => request;
        else replaceRequest = options.replaceRequest;
      }
    }
    const getOptions = optionHandler ? (c) => {
      const options2 = optionHandler(c);
      return Array.isArray(options2) ? options2 : [options2];
    } : (c) => {
      let executionContext = void 0;
      try {
        executionContext = c.executionCtx;
      } catch {
      }
      return [c.env, executionContext];
    };
    const defaultReplaceRequest = (c) => {
      const mountedRoutePath = routePath(c);
      return createMountedRequest(c, mountedRoutePath.replace(/\/?\*$/, ""), mountedRoutePath);
    };
    const handler = async (c, next) => {
      const res = await applicationHandler(replaceRequest ? replaceRequest(c.req.raw) : defaultReplaceRequest(c), ...getOptions(c));
      if (res) return res;
      await next();
    };
    this.#addRoute("ALL", mergePath(path2, "*"), handler);
    return this;
  }
  #addRoute(method, path2, handler, baseRoutePath) {
    path2 = mergePath(this._basePath, path2);
    const r = {
      basePath: baseRoutePath !== void 0 ? mergePath(this._basePath, baseRoutePath) : this._basePath,
      path: path2,
      method,
      handler
    };
    this.router.add(method, path2, [handler, r]);
    this.routes.push(r);
  }
  #handleError(err, c) {
    if (err instanceof Error) return this.errorHandler(err, c);
    throw err;
  }
  #dispatch(request, executionCtx, env, method) {
    if (method === "HEAD") return (async () => new Response(null, await this.#dispatch(request, executionCtx, env, "GET")))();
    const path2 = this.getPath(request, { env });
    const matchResult = this.router.match(method, path2);
    const c = new Context(request, {
      path: path2,
      matchResult,
      env,
      executionCtx,
      notFoundHandler: this.#notFoundHandler
    });
    if (matchResult[0].length === 1) {
      let res;
      try {
        res = matchResult[0][0][0][0](c, async () => {
          c.res = await this.#notFoundHandler(c);
        });
      } catch (err) {
        return this.#handleError(err, c);
      }
      return res instanceof Promise ? res.then((resolved) => resolved || (c.finalized ? c.res : this.#notFoundHandler(c))).catch((err) => this.#handleError(err, c)) : res ?? this.#notFoundHandler(c);
    }
    const composed = compose(matchResult[0], this.errorHandler, this.#notFoundHandler);
    return (async () => {
      try {
        const context = await composed(c);
        if (!context.finalized) throw new Error("Context is not finalized. Did you forget to return a Response object or `await next()`?");
        return context.res;
      } catch (err) {
        return this.#handleError(err, c);
      }
    })();
  }
  /**
  * `.fetch()` will be entry point of your app.
  *
  * @see {@link https://hono.dev/docs/api/hono#fetch}
  *
  * @param {Request} request - request Object of request
  * @param {Env} env - env Object
  * @param {ExecutionContext} executionCtx - context of execution
  * @returns {Response | Promise<Response>} response of request
  *
  */
  fetch = (request, ...rest) => {
    return this.#dispatch(request, rest[1], rest[0], request.method);
  };
  /**
  * `.request()` is a useful method for testing.
  * You can pass a URL or pathname to send a GET request.
  * app will return a Response object.
  * ```ts
  * test('GET /hello is ok', async () => {
  *   const res = await app.request('/hello')
  *   expect(res.status).toBe(200)
  * })
  * ```
  * @see https://hono.dev/docs/api/hono#request
  */
  request = (input, requestInit, Env, executionCtx) => {
    if (input instanceof Request) return this.fetch(requestInit ? new Request(input, requestInit) : input, Env, executionCtx);
    input = input.toString();
    return this.fetch(new Request(/^https?:\/\//.test(input) ? input : `http://localhost${mergePath("/", input)}`, requestInit), Env, executionCtx);
  };
  /**
  * `.fire()` automatically adds a global fetch event listener.
  * This can be useful for environments that adhere to the Service Worker API, such as non-ES module Cloudflare Workers.
  * @deprecated
  * Use `fire` from `hono/service-worker` instead.
  * ```ts
  * import { Hono } from 'hono'
  * import { fire } from 'hono/service-worker'
  *
  * const app = new Hono()
  * // ...
  * fire(app)
  * ```
  * @see https://hono.dev/docs/api/hono#fire
  * @see https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API
  * @see https://developers.cloudflare.com/workers/reference/migrate-to-module-workers/
  */
  fire = () => {
    addEventListener("fetch", (event) => {
      event.respondWith(this.#dispatch(event.request, event, void 0, event.request.method));
    });
  };
};

// node_modules/hono/dist/router/utils.js
var createNullObject = () => /* @__PURE__ */ Object.create(null);

// node_modules/hono/dist/router/reg-exp-router/matcher.js
var emptyParam = [];
function match(method, path2) {
  const matchers = this.buildAllMatchers();
  const match2 = (method2, path3) => {
    const matcher = matchers[method2] || matchers["ALL"];
    const staticMatch = matcher[2][path3];
    if (staticMatch) return staticMatch;
    const match3 = path3.match(matcher[0]);
    if (!match3) return [[], emptyParam];
    const index = match3.indexOf("", 1);
    return [matcher[1][index], match3];
  };
  this.match = match2;
  return match2(method, path2);
}

// node_modules/hono/dist/router/reg-exp-router/node.js
var LABEL_REG_EXP_STR = "[^/]+";
var ONLY_WILDCARD_REG_EXP_STR = "[^]*";
var TAIL_WILDCARD_REG_EXP_STR = "(?:|/[^]*)";
var PATH_ERROR = Symbol();
var regExpMetaChars = /* @__PURE__ */ new Set(".\\+*[^]$()");
function compareKey(a, b) {
  if (a.length === 1) return b.length === 1 ? a < b ? -1 : 1 : -1;
  if (b.length === 1) return 1;
  if (a === "[^]*" || a === "(?:|/[^]*)") return b === "[^]*" ? -1 : 1;
  else if (b === "[^]*" || b === "(?:|/[^]*)") return -1;
  if (a === "[^/]+") return 1;
  else if (b === "[^/]+") return -1;
  return a.length === b.length ? a < b ? -1 : 1 : b.length - a.length;
}
var Node = class Node2 {
  #index;
  #varIndex;
  #children = createNullObject();
  insert(tokens, index, paramMap, context, keys) {
    let node = this;
    for (let i = 0, len = tokens.length; i < len; i++) {
      const token = tokens[i];
      const pattern = token.length === 1 ? token === "*" ? i === len - 1 ? [
        "",
        "",
        ONLY_WILDCARD_REG_EXP_STR
      ] : [
        "",
        "",
        LABEL_REG_EXP_STR
      ] : null : token === "/*" ? [
        "",
        "",
        TAIL_WILDCARD_REG_EXP_STR
      ] : token.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
      let nextNode;
      if (pattern) {
        const name = pattern[1];
        let regexpStr = pattern[2] || "[^/]+";
        if (name && pattern[2]) {
          if (new RegExp(regexpStr).test("")) throw PATH_ERROR;
          regexpStr = regexpStr.replace(/^\((?!\?:)(?=[^)]+\)$)/, "(?:");
          if (/\((?!\?:)/.test(regexpStr)) throw PATH_ERROR;
          if (regexpStr.length === 1 && regExpMetaChars.has(regexpStr)) throw PATH_ERROR;
        }
        keys.push(regexpStr);
        nextNode = node.#children[regexpStr];
        if (!nextNode) {
          if (regexpStr !== "[^]*" && regexpStr !== "(?:|/[^]*)") {
            for (const k in node.#children) if ((regexpStr.length > 1 || k.length > 1) && k !== "[^]*" && k !== "(?:|/[^]*)") throw PATH_ERROR;
          }
          nextNode = node.#children[regexpStr] = new Node2();
        }
        if (name !== "") {
          nextNode.#varIndex ??= context.varIndex++;
          paramMap.push([name, nextNode.#varIndex]);
        }
      } else {
        keys.push(token);
        nextNode = node.#children[token];
        if (!nextNode) {
          for (const k in node.#children) if (k.length > 1 && k !== "[^]*" && k !== "(?:|/[^]*)") throw PATH_ERROR;
          nextNode = node.#children[token] = new Node2();
        }
      }
      node = nextNode;
    }
    if (node.#index !== void 0) throw PATH_ERROR;
    node.#index = index;
  }
  buildRegExpStr() {
    const strList = Object.keys(this.#children).sort(compareKey).map((k) => {
      const c = this.#children[k];
      const childStr = c.buildRegExpStr();
      return childStr === "" ? "" : (typeof c.#varIndex === "number" ? `(${k})@${c.#varIndex}` : regExpMetaChars.has(k) ? `\\${k}` : k) + childStr;
    }).filter(Boolean);
    if (typeof this.#index === "number" && this.#index !== -1) strList.unshift(`#${this.#index}`);
    if (strList.length === 0) return "";
    if (strList.length === 1) return strList[0];
    return "(?:" + strList.join("|") + ")";
  }
};

// node_modules/hono/dist/router/reg-exp-router/trie.js
var Trie = class {
  #context = { varIndex: 0 };
  #root = new Node();
  #index = 0;
  paths = createNullObject();
  insert(path2, isStatic) {
    const keys = [];
    if (isStatic) {
      this.#root.insert(path2.split(""), -1, [], this.#context, keys);
      this.paths[path2] = [
        -1,
        [],
        keys
      ];
      return;
    }
    const paramAssoc = [];
    const groups = [];
    let markedPath = path2;
    for (let i = 0; ; ) {
      let replaced = false;
      markedPath = markedPath.replace(/\{(?:\{[\d,]+\}|[^}])+\}/g, (m) => {
        const mark = `@\\${i}`;
        groups[i] = [mark, m];
        i++;
        replaced = true;
        return mark;
      });
      if (!replaced) break;
    }
    const tokens = markedPath.match(/(?::[^\/]+)|(?:\/\*$)|./gs) || [];
    for (let i = groups.length - 1; i >= 0; i--) {
      const [mark] = groups[i];
      for (let j = tokens.length - 1; j >= 0; j--) if (tokens[j].indexOf(mark) !== -1) {
        tokens[j] = tokens[j].replace(mark, groups[i][1]);
        break;
      }
    }
    this.#root.insert(tokens, this.#index, paramAssoc, this.#context, keys);
    this.paths[path2] = [
      this.#index++,
      paramAssoc,
      keys
    ];
  }
  buildRegExp() {
    let regexp = this.#root.buildRegExpStr();
    if (regexp === "") return [
      /^$/,
      [],
      []
    ];
    let captureIndex = 0;
    const indexReplacementMap = [];
    const paramReplacementMap = [];
    regexp = regexp.replace(/#(\d+)|@(\d+)|\.\*\$/g, (_, handlerIndex, paramIndex) => {
      if (handlerIndex !== void 0) {
        indexReplacementMap[++captureIndex] = Number(handlerIndex);
        return "$()";
      }
      if (paramIndex !== void 0) {
        paramReplacementMap[Number(paramIndex)] = ++captureIndex;
        return "";
      }
      return "";
    });
    return [
      new RegExp(`^${regexp}`),
      indexReplacementMap,
      paramReplacementMap
    ];
  }
};

// node_modules/hono/dist/router/reg-exp-router/router.js
function endsWithWildcard(keys) {
  const tail = keys[keys.length - 1];
  return tail === "[^]*" || tail === "(?:|/[^]*)";
}
function covers(wildcard, target) {
  const last = wildcard.length - 1;
  for (let i = 0; i < last; i++) if (wildcard[i] !== target[i]) return false;
  return wildcard[last] === "[^]*" || target.length === last || target[last] === "/";
}
var RegExpRouter = class {
  name = "RegExpRouter";
  #handlers;
  #tries;
  constructor() {
    this.#handlers = { ["ALL"]: [] };
    this.#tries = { ["ALL"]: new Trie() };
  }
  #insertPath(method, path2) {
    try {
      this.#tries[method].insert(path2, !/\*|\/:/.test(path2));
    } catch (e) {
      throw e === PATH_ERROR ? new UnsupportedPathError(path2) : e;
    }
  }
  add(method, path2, handler) {
    const handlers = this.#handlers;
    if (!handlers) throw new Error(MESSAGE_MATCHER_IS_ALREADY_BUILT);
    const tries = this.#tries;
    if (!handlers[method]) {
      tries[method] = new Trie();
      handlers[method] = [...handlers["ALL"]];
      for (const p in tries["ALL"].paths) this.#insertPath(method, p);
    }
    if (path2 === "/*") path2 = "*";
    const methods = method === "ALL" ? Object.keys(handlers) : [method];
    const paths = checkOptionalParameter(path2) || [path2];
    for (const path3 of paths) for (const m of methods) {
      if (!tries[m].paths[path3]) this.#insertPath(m, path3);
      handlers[m].push([handler, path3]);
    }
  }
  match = match;
  buildAllMatchers() {
    const matchers = createNullObject();
    for (const method of Object.keys(this.#handlers)) matchers[method] = this.#buildMatcher(method);
    this.#handlers = this.#tries = void 0;
    return matchers;
  }
  #buildMatcher(method) {
    const handlers = this.#handlers[method];
    const trie = this.#tries[method];
    const staticMap = createNullObject();
    const handlerData = [];
    const [regexp, indexReplacementMap, paramReplacementMap] = trie.buildRegExp();
    const own = createNullObject();
    const entries = handlers.map(([h, p], i) => {
      (own[p] ??= []).push(i);
      return [h, trie.paths[p][1].reduceRight((map, [key, varIndex]) => {
        map[key] = paramReplacementMap[varIndex];
        return map;
      }, createNullObject())];
    });
    const wildcards = Object.keys(own).filter((p) => endsWithWildcard(trie.paths[p][2]));
    for (const path2 in trie.paths) {
      const [index, , keys] = trie.paths[path2];
      const indexes = [...own[path2]];
      for (const p of wildcards) if (p !== path2 && covers(trie.paths[p][2], keys)) indexes.push(...own[p]);
      const data = indexes.sort((a, b) => a - b).map((i) => entries[i]);
      if (index === -1) {
        const last = Math.max(-1, ...data.flatMap(([, map]) => Object.values(map)));
        staticMap[path2] = [data, last === -1 ? emptyParam : path2.match(regexp).slice(0, last + 1)];
      } else handlerData[index] = data;
    }
    return [
      regexp,
      indexReplacementMap.map((i) => handlerData[i]),
      staticMap
    ];
  }
};

// node_modules/hono/dist/router/smart-router/router.js
var SmartRouter = class {
  name = "SmartRouter";
  #routers = [];
  #routes = [];
  constructor(init) {
    this.#routers = init.routers;
  }
  add(method, path2, handler) {
    if (!this.#routes) throw new Error(MESSAGE_MATCHER_IS_ALREADY_BUILT);
    this.#routes.push([
      method,
      path2,
      handler
    ]);
  }
  match(method, path2) {
    if (!this.#routes) throw new Error("Fatal error");
    const routers = this.#routers;
    const routes = this.#routes;
    const len = routers.length;
    let i = 0;
    let res;
    for (; i < len; i++) {
      const router = routers[i];
      try {
        for (let i2 = 0, len2 = routes.length; i2 < len2; i2++) router.add(...routes[i2]);
        res = router.match(method, path2);
      } catch (e) {
        if (e instanceof UnsupportedPathError) continue;
        throw e;
      }
      this.match = router.match.bind(router);
      this.#routers = [router];
      this.#routes = void 0;
      break;
    }
    if (i === len) throw new Error("Fatal error");
    this.name = `SmartRouter + ${this.activeRouter.name}`;
    return res;
  }
  get activeRouter() {
    if (this.#routes || this.#routers.length !== 1) throw new Error("No active router has been determined yet.");
    return this.#routers[0];
  }
};

// node_modules/hono/dist/router/trie-router/node.js
var emptyParams = createNullObject();
var order = 0;
var Node3 = class Node4 {
  #methods = [];
  #children = createNullObject();
  #patterns = [];
  #pattern;
  #params = emptyParams;
  insert(method, path2, handler) {
    let curNode = this;
    const parts = splitRoutingPath(path2);
    const possibleKeys = /* @__PURE__ */ new Set();
    let i = 0;
    for (const p of parts) {
      const nextP = parts[++i];
      const pattern = getPattern(p, nextP) || (nextP === void 0 && p && p.indexOf("*") === p.length - 1 ? p : null);
      const isParam = Array.isArray(pattern);
      const key = isParam ? pattern[0] : pattern || p;
      const child = curNode.#children[key] ||= new Node4();
      if (pattern && !child.#pattern) {
        child.#pattern = pattern;
        curNode.#patterns.push(child);
      }
      curNode = child;
      if (isParam) possibleKeys.add(pattern[1]);
    }
    const methodMap = createNullObject();
    methodMap[method] = {
      handler,
      possibleKeys: [...possibleKeys],
      score: ++order
    };
    curNode.#methods.push(methodMap);
  }
  #pushHandlerSets(handlerSets, node, method, nodeParams, params) {
    for (let i = 0, len = node.#methods.length; i < len; i++) {
      const m = node.#methods[i];
      const handlerSet = m[method] || m["ALL"];
      if (handlerSet) {
        handlerSet.params = createNullObject();
        handlerSets.push(handlerSet);
        for (let i2 = 0, len2 = handlerSet.possibleKeys.length; i2 < len2; i2++) {
          const key = handlerSet.possibleKeys[i2];
          handlerSet.params[key] = params?.[key] && !i2 ? params[key] : nodeParams[key] ?? params?.[key];
        }
      }
    }
  }
  search(method, path2) {
    const handlerSets = [];
    this.#params = emptyParams;
    let curNodes = [this];
    const parts = splitPath(path2);
    const curNodesQueue = [];
    const len = parts.length;
    let partOffsets = null;
    for (let i = 0; i < len; i++) {
      const part = parts[i];
      const isLast = i === len - 1;
      const tempNodes = [];
      for (let j = 0, len2 = curNodes.length; j < len2; j++) {
        const node = curNodes[j];
        const nextNode = node.#children[part];
        if (nextNode) {
          nextNode.#params = node.#params;
          if (isLast) {
            if (nextNode.#children["*"]) this.#pushHandlerSets(handlerSets, nextNode.#children["*"], method, node.#params);
            this.#pushHandlerSets(handlerSets, nextNode, method, node.#params);
          } else tempNodes.push(nextNode);
        }
        for (const child of node.#patterns) {
          const pattern = child.#pattern;
          const params = node.#params === emptyParams ? {} : { ...node.#params };
          if (typeof pattern === "string") {
            if (pattern === "*" || part.startsWith(pattern.slice(0, -1))) {
              this.#pushHandlerSets(handlerSets, child, method, node.#params);
              if (pattern === "*") {
                child.#params = params;
                tempNodes.push(child);
              }
            }
            continue;
          }
          const [, name, matcher] = pattern;
          if (!part && matcher === true) continue;
          if (matcher !== true) {
            if (!partOffsets) {
              partOffsets = [];
              let offset = path2[0] === "/" ? 1 : 0;
              for (let p = 0; p < len; p++) {
                partOffsets[p] = offset;
                offset += parts[p].length + 1;
              }
            }
            const restPathString = path2.slice(partOffsets[i]);
            const m = matcher.exec(restPathString);
            if (m) {
              if (!Object.hasOwn(params, name)) params[name] = m[0];
              this.#pushHandlerSets(handlerSets, child, method, node.#params, params);
              if (m[0].length === restPathString.length && child.#children["*"]) this.#pushHandlerSets(handlerSets, child.#children["*"], method, node.#params, params);
              for (const _ in child.#children) {
                child.#params = params;
                const componentCount = m[0].match(/\//g)?.length ?? 0;
                (curNodesQueue[componentCount] ||= []).push(child);
                break;
              }
              continue;
            }
          }
          if (matcher === true || matcher.test(part)) {
            if (!Object.hasOwn(params, name)) params[name] = part;
            if (isLast) {
              this.#pushHandlerSets(handlerSets, child, method, params, node.#params);
              if (child.#children["*"]) this.#pushHandlerSets(handlerSets, child.#children["*"], method, params, node.#params);
            } else {
              child.#params = params;
              tempNodes.push(child);
            }
          }
        }
      }
      const shifted = curNodesQueue.shift();
      curNodes = shifted ? tempNodes.concat(shifted) : tempNodes;
    }
    if (handlerSets[1]) handlerSets.sort((a, b) => {
      return a.score - b.score;
    });
    return [handlerSets.map(({ handler, params }) => [handler, params])];
  }
};

// node_modules/hono/dist/router/trie-router/router.js
var TrieRouter = class {
  name = "TrieRouter";
  #node = new Node3();
  add(method, path2, handler) {
    for (const result of checkOptionalParameter(path2) || [path2]) this.#node.insert(method, result, handler);
  }
  match(method, path2) {
    return this.#node.search(method, path2);
  }
};

// node_modules/hono/dist/hono.js
var Hono3 = class extends Hono {
  /**
  * Creates an instance of the Hono class.
  *
  * @param options - Optional configuration options for the Hono instance.
  */
  constructor(options = {}) {
    super(options);
    this.router = options.router ?? new SmartRouter({ routers: [new RegExpRouter(), new TrieRouter()] });
  }
};

// worker/auth.ts
init_lib();
var ITERATIONS = 15e4;
var SESSION_COOKIE = "cc_session";
var SESSION_DAYS = 30;
var enc = new TextEncoder();
function toB64(bytes) {
  const arr = new Uint8Array(bytes);
  let s = "";
  for (const b of arr) s += String.fromCharCode(b);
  return btoa(s);
}
async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, [
    "deriveBits"
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: enc.encode(salt), iterations: ITERATIONS, hash: "SHA-256" },
    key,
    256
  );
  return toB64(bits);
}
function newSalt() {
  return toB64(crypto.getRandomValues(new Uint8Array(16)).buffer);
}
async function sha2562(value) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(value));
  return toB64(digest);
}
function validatePassword(password) {
  if (password.length < 8) return "Password must be at least 8 characters.";
  if (password.length > 128) return "Password is too long.";
  if (!/[A-Za-z]/.test(password)) return "Password must contain a letter.";
  if (!/[0-9]/.test(password)) return "Password must contain a number.";
  return null;
}
function setSessionCookie(c, token) {
  const proto = c.req.header("x-forwarded-proto") || new URL(c.req.url).protocol.replace(":", "");
  const secure = proto === "https" ? "; Secure" : "";
  c.header(
    "Set-Cookie",
    `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`
  );
}
function clearSessionCookie(c) {
  c.header("Set-Cookie", `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}
async function createSession(env, userId, userAgent) {
  const token = toB64(crypto.getRandomValues(new Uint8Array(32)).buffer).replace(/[^a-zA-Z0-9]/g, "");
  const expires = new Date(Date.now() + SESSION_DAYS * 86400 * 1e3).toISOString();
  await env.DB.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, user_agent, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).bind(nid("ses"), userId, await sha2562(token), userAgent, nowIso(), expires).run();
  return token;
}
function readCookie(header, name) {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return null;
}
var loadUser = async (c, next) => {
  c.set("user", null);
  const token = readCookie(c.req.header("cookie"), SESSION_COOKIE);
  if (token) {
    const row = await c.env.DB.prepare(
      `SELECT u.id, u.email, u.full_name, u.role, u.city_id, u.department_id, u.preferred_language,
              s.expires_at, u.is_active
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ?`
    ).bind(await sha2562(token)).first();
    if (row && row.is_active === 1 && new Date(row.expires_at).getTime() > Date.now()) {
      const user = {
        id: row.id,
        email: row.email,
        fullName: row.full_name,
        role: row.role,
        cityId: row.city_id,
        departmentId: row.department_id,
        preferredLanguage: row.preferred_language
      };
      c.set("user", user);
    }
  }
  await next();
};
var currentUser = (c) => {
  const user = c.get("user");
  if (!user) throw new HttpError(401, "Please sign in to continue.");
  return user;
};
var requireRole = (...roles) => async (c, next) => {
  const user = currentUser(c);
  if (!roles.includes(user.role)) {
    throw new HttpError(403, "Your account does not have access to this action.");
  }
  await next();
};
var AUTHORITY = ["officer", "admin", "super_admin"];
var sameOriginOnly = async (c, next) => {
  const method = c.req.method;
  if (method !== "GET" && method !== "HEAD") {
    if (c.req.header("sec-fetch-site") === "cross-site") {
      throw new HttpError(403, "Cross-site request blocked.");
    }
    const origin = c.req.header("origin");
    const host = c.req.header("host");
    if (origin && host) {
      let originHost = "";
      try {
        originHost = new URL(origin).host;
      } catch {
        throw new HttpError(403, "Invalid request origin.");
      }
      if (originHost !== host) throw new HttpError(403, "Cross-site request blocked.");
    }
  }
  await next();
};
async function deleteOtherSessions(c, userId) {
  const token = readCookie(c.req.header("cookie"), SESSION_COOKIE);
  if (!token) return;
  const hash = await sha2562(token);
  await c.env.DB.prepare(`DELETE FROM sessions WHERE user_id = ? AND token_hash != ?`).bind(userId, hash).run();
}
async function destroySession(c) {
  const token = readCookie(c.req.header("cookie"), SESSION_COOKIE);
  if (token) {
    await c.env.DB.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(await sha2562(token)).run();
  }
  clearSessionCookie(c);
}
async function recordLogin(env, user, ip) {
  await env.DB.prepare(`UPDATE users SET last_login_at = ? WHERE id = ?`).bind(nowIso(), user.id).run();
  await audit(env, user, "auth.login", "user", user.id, {}, ip);
}

// worker/index.ts
init_lib();

// worker/security.ts
var isProduction = (env) => env.ENVIRONMENT === "production";
var DEMO_EMAIL_DOMAIN = "citycare.in";
function demoAccountsAllowed(env) {
  return !isProduction(env) || env.DEMO_MODE === "true";
}
function isDemoAccountEmail(email) {
  return email.trim().toLowerCase().endsWith(`@${DEMO_EMAIL_DOMAIN}`);
}
function contentSecurityPolicy(env) {
  const dev = !isProduction(env);
  const script = dev ? "'self' 'unsafe-inline'" : "'self'";
  const connect = dev ? "'self' ws://127.0.0.1:5173 ws://localhost:5173 http://127.0.0.1:8787 http://localhost:8787" : "'self'";
  const directives = [
    "default-src 'self'",
    `script-src ${script}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://tile.openstreetmap.org",
    "media-src 'self' blob:",
    `connect-src ${connect}`,
    "worker-src 'self' blob:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'"
  ];
  if (!dev) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}
function securityHeaders(env) {
  const headers = {
    "Content-Security-Policy": contentSecurityPolicy(env),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "DENY",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Permissions-Policy": "geolocation=(self), microphone=(self), camera=(self), payment=()"
  };
  if (isProduction(env)) {
    headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains";
  }
  return headers;
}

// worker/routes/auth.ts
init_lib();

// node_modules/zod/v3/external.js
var external_exports = {};
__export(external_exports, {
  BRAND: () => BRAND,
  DIRTY: () => DIRTY,
  EMPTY_PATH: () => EMPTY_PATH,
  INVALID: () => INVALID,
  NEVER: () => NEVER,
  OK: () => OK,
  ParseStatus: () => ParseStatus,
  Schema: () => ZodType,
  ZodAny: () => ZodAny,
  ZodArray: () => ZodArray,
  ZodBigInt: () => ZodBigInt,
  ZodBoolean: () => ZodBoolean,
  ZodBranded: () => ZodBranded,
  ZodCatch: () => ZodCatch,
  ZodDate: () => ZodDate,
  ZodDefault: () => ZodDefault,
  ZodDiscriminatedUnion: () => ZodDiscriminatedUnion,
  ZodEffects: () => ZodEffects,
  ZodEnum: () => ZodEnum,
  ZodError: () => ZodError,
  ZodFirstPartyTypeKind: () => ZodFirstPartyTypeKind,
  ZodFunction: () => ZodFunction,
  ZodIntersection: () => ZodIntersection,
  ZodIssueCode: () => ZodIssueCode,
  ZodLazy: () => ZodLazy,
  ZodLiteral: () => ZodLiteral,
  ZodMap: () => ZodMap,
  ZodNaN: () => ZodNaN,
  ZodNativeEnum: () => ZodNativeEnum,
  ZodNever: () => ZodNever,
  ZodNull: () => ZodNull,
  ZodNullable: () => ZodNullable,
  ZodNumber: () => ZodNumber,
  ZodObject: () => ZodObject,
  ZodOptional: () => ZodOptional,
  ZodParsedType: () => ZodParsedType,
  ZodPipeline: () => ZodPipeline,
  ZodPromise: () => ZodPromise,
  ZodReadonly: () => ZodReadonly,
  ZodRecord: () => ZodRecord,
  ZodSchema: () => ZodType,
  ZodSet: () => ZodSet,
  ZodString: () => ZodString,
  ZodSymbol: () => ZodSymbol,
  ZodTransformer: () => ZodEffects,
  ZodTuple: () => ZodTuple,
  ZodType: () => ZodType,
  ZodUndefined: () => ZodUndefined,
  ZodUnion: () => ZodUnion,
  ZodUnknown: () => ZodUnknown,
  ZodVoid: () => ZodVoid,
  addIssueToContext: () => addIssueToContext,
  any: () => anyType,
  array: () => arrayType,
  bigint: () => bigIntType,
  boolean: () => booleanType,
  coerce: () => coerce,
  custom: () => custom,
  date: () => dateType,
  datetimeRegex: () => datetimeRegex,
  defaultErrorMap: () => en_default,
  discriminatedUnion: () => discriminatedUnionType,
  effect: () => effectsType,
  enum: () => enumType,
  function: () => functionType,
  getErrorMap: () => getErrorMap,
  getParsedType: () => getParsedType,
  instanceof: () => instanceOfType,
  intersection: () => intersectionType,
  isAborted: () => isAborted,
  isAsync: () => isAsync,
  isDirty: () => isDirty,
  isValid: () => isValid,
  late: () => late,
  lazy: () => lazyType,
  literal: () => literalType,
  makeIssue: () => makeIssue,
  map: () => mapType,
  nan: () => nanType,
  nativeEnum: () => nativeEnumType,
  never: () => neverType,
  null: () => nullType,
  nullable: () => nullableType,
  number: () => numberType,
  object: () => objectType,
  objectUtil: () => objectUtil,
  oboolean: () => oboolean,
  onumber: () => onumber,
  optional: () => optionalType,
  ostring: () => ostring,
  pipeline: () => pipelineType,
  preprocess: () => preprocessType,
  promise: () => promiseType,
  quotelessJson: () => quotelessJson,
  record: () => recordType,
  set: () => setType,
  setErrorMap: () => setErrorMap,
  strictObject: () => strictObjectType,
  string: () => stringType,
  symbol: () => symbolType,
  transformer: () => effectsType,
  tuple: () => tupleType,
  undefined: () => undefinedType,
  union: () => unionType,
  unknown: () => unknownType,
  util: () => util,
  void: () => voidType
});

// node_modules/zod/v3/helpers/util.js
var util;
(function(util2) {
  util2.assertEqual = (_) => {
  };
  function assertIs(_arg) {
  }
  util2.assertIs = assertIs;
  function assertNever(_x) {
    throw new Error();
  }
  util2.assertNever = assertNever;
  util2.arrayToEnum = (items) => {
    const obj = {};
    for (const item of items) {
      obj[item] = item;
    }
    return obj;
  };
  util2.getValidEnumValues = (obj) => {
    const validKeys = util2.objectKeys(obj).filter((k) => typeof obj[obj[k]] !== "number");
    const filtered = {};
    for (const k of validKeys) {
      filtered[k] = obj[k];
    }
    return util2.objectValues(filtered);
  };
  util2.objectValues = (obj) => {
    return util2.objectKeys(obj).map(function(e) {
      return obj[e];
    });
  };
  util2.objectKeys = typeof Object.keys === "function" ? (obj) => Object.keys(obj) : (object) => {
    const keys = [];
    for (const key in object) {
      if (Object.prototype.hasOwnProperty.call(object, key)) {
        keys.push(key);
      }
    }
    return keys;
  };
  util2.find = (arr, checker) => {
    for (const item of arr) {
      if (checker(item))
        return item;
    }
    return void 0;
  };
  util2.isInteger = typeof Number.isInteger === "function" ? (val) => Number.isInteger(val) : (val) => typeof val === "number" && Number.isFinite(val) && Math.floor(val) === val;
  function joinValues(array, separator = " | ") {
    return array.map((val) => typeof val === "string" ? `'${val}'` : val).join(separator);
  }
  util2.joinValues = joinValues;
  util2.jsonStringifyReplacer = (_, value) => {
    if (typeof value === "bigint") {
      return value.toString();
    }
    return value;
  };
})(util || (util = {}));
var objectUtil;
(function(objectUtil2) {
  objectUtil2.mergeShapes = (first, second) => {
    return {
      ...first,
      ...second
      // second overwrites first
    };
  };
})(objectUtil || (objectUtil = {}));
var ZodParsedType = util.arrayToEnum([
  "string",
  "nan",
  "number",
  "integer",
  "float",
  "boolean",
  "date",
  "bigint",
  "symbol",
  "function",
  "undefined",
  "null",
  "array",
  "object",
  "unknown",
  "promise",
  "void",
  "never",
  "map",
  "set"
]);
var getParsedType = (data) => {
  const t = typeof data;
  switch (t) {
    case "undefined":
      return ZodParsedType.undefined;
    case "string":
      return ZodParsedType.string;
    case "number":
      return Number.isNaN(data) ? ZodParsedType.nan : ZodParsedType.number;
    case "boolean":
      return ZodParsedType.boolean;
    case "function":
      return ZodParsedType.function;
    case "bigint":
      return ZodParsedType.bigint;
    case "symbol":
      return ZodParsedType.symbol;
    case "object":
      if (Array.isArray(data)) {
        return ZodParsedType.array;
      }
      if (data === null) {
        return ZodParsedType.null;
      }
      if (data.then && typeof data.then === "function" && data.catch && typeof data.catch === "function") {
        return ZodParsedType.promise;
      }
      if (typeof Map !== "undefined" && data instanceof Map) {
        return ZodParsedType.map;
      }
      if (typeof Set !== "undefined" && data instanceof Set) {
        return ZodParsedType.set;
      }
      if (typeof Date !== "undefined" && data instanceof Date) {
        return ZodParsedType.date;
      }
      return ZodParsedType.object;
    default:
      return ZodParsedType.unknown;
  }
};

// node_modules/zod/v3/ZodError.js
var ZodIssueCode = util.arrayToEnum([
  "invalid_type",
  "invalid_literal",
  "custom",
  "invalid_union",
  "invalid_union_discriminator",
  "invalid_enum_value",
  "unrecognized_keys",
  "invalid_arguments",
  "invalid_return_type",
  "invalid_date",
  "invalid_string",
  "too_small",
  "too_big",
  "invalid_intersection_types",
  "not_multiple_of",
  "not_finite"
]);
var quotelessJson = (obj) => {
  const json2 = JSON.stringify(obj, null, 2);
  return json2.replace(/"([^"]+)":/g, "$1:");
};
var ZodError = class _ZodError extends Error {
  get errors() {
    return this.issues;
  }
  constructor(issues) {
    super();
    this.issues = [];
    this.addIssue = (sub) => {
      this.issues = [...this.issues, sub];
    };
    this.addIssues = (subs = []) => {
      this.issues = [...this.issues, ...subs];
    };
    const actualProto = new.target.prototype;
    if (Object.setPrototypeOf) {
      Object.setPrototypeOf(this, actualProto);
    } else {
      this.__proto__ = actualProto;
    }
    this.name = "ZodError";
    this.issues = issues;
  }
  format(_mapper) {
    const mapper = _mapper || function(issue) {
      return issue.message;
    };
    const fieldErrors = { _errors: [] };
    const processError = (error) => {
      for (const issue of error.issues) {
        if (issue.code === "invalid_union") {
          issue.unionErrors.map(processError);
        } else if (issue.code === "invalid_return_type") {
          processError(issue.returnTypeError);
        } else if (issue.code === "invalid_arguments") {
          processError(issue.argumentsError);
        } else if (issue.path.length === 0) {
          fieldErrors._errors.push(mapper(issue));
        } else {
          let curr = fieldErrors;
          let i = 0;
          while (i < issue.path.length) {
            const el = issue.path[i];
            const terminal = i === issue.path.length - 1;
            if (!terminal) {
              curr[el] = curr[el] || { _errors: [] };
            } else {
              curr[el] = curr[el] || { _errors: [] };
              curr[el]._errors.push(mapper(issue));
            }
            curr = curr[el];
            i++;
          }
        }
      }
    };
    processError(this);
    return fieldErrors;
  }
  static assert(value) {
    if (!(value instanceof _ZodError)) {
      throw new Error(`Not a ZodError: ${value}`);
    }
  }
  toString() {
    return this.message;
  }
  get message() {
    return JSON.stringify(this.issues, util.jsonStringifyReplacer, 2);
  }
  get isEmpty() {
    return this.issues.length === 0;
  }
  flatten(mapper = (issue) => issue.message) {
    const fieldErrors = {};
    const formErrors = [];
    for (const sub of this.issues) {
      if (sub.path.length > 0) {
        const firstEl = sub.path[0];
        fieldErrors[firstEl] = fieldErrors[firstEl] || [];
        fieldErrors[firstEl].push(mapper(sub));
      } else {
        formErrors.push(mapper(sub));
      }
    }
    return { formErrors, fieldErrors };
  }
  get formErrors() {
    return this.flatten();
  }
};
ZodError.create = (issues) => {
  const error = new ZodError(issues);
  return error;
};

// node_modules/zod/v3/locales/en.js
var errorMap = (issue, _ctx) => {
  let message;
  switch (issue.code) {
    case ZodIssueCode.invalid_type:
      if (issue.received === ZodParsedType.undefined) {
        message = "Required";
      } else {
        message = `Expected ${issue.expected}, received ${issue.received}`;
      }
      break;
    case ZodIssueCode.invalid_literal:
      message = `Invalid literal value, expected ${JSON.stringify(issue.expected, util.jsonStringifyReplacer)}`;
      break;
    case ZodIssueCode.unrecognized_keys:
      message = `Unrecognized key(s) in object: ${util.joinValues(issue.keys, ", ")}`;
      break;
    case ZodIssueCode.invalid_union:
      message = `Invalid input`;
      break;
    case ZodIssueCode.invalid_union_discriminator:
      message = `Invalid discriminator value. Expected ${util.joinValues(issue.options)}`;
      break;
    case ZodIssueCode.invalid_enum_value:
      message = `Invalid enum value. Expected ${util.joinValues(issue.options)}, received '${issue.received}'`;
      break;
    case ZodIssueCode.invalid_arguments:
      message = `Invalid function arguments`;
      break;
    case ZodIssueCode.invalid_return_type:
      message = `Invalid function return type`;
      break;
    case ZodIssueCode.invalid_date:
      message = `Invalid date`;
      break;
    case ZodIssueCode.invalid_string:
      if (typeof issue.validation === "object") {
        if ("includes" in issue.validation) {
          message = `Invalid input: must include "${issue.validation.includes}"`;
          if (typeof issue.validation.position === "number") {
            message = `${message} at one or more positions greater than or equal to ${issue.validation.position}`;
          }
        } else if ("startsWith" in issue.validation) {
          message = `Invalid input: must start with "${issue.validation.startsWith}"`;
        } else if ("endsWith" in issue.validation) {
          message = `Invalid input: must end with "${issue.validation.endsWith}"`;
        } else {
          util.assertNever(issue.validation);
        }
      } else if (issue.validation !== "regex") {
        message = `Invalid ${issue.validation}`;
      } else {
        message = "Invalid";
      }
      break;
    case ZodIssueCode.too_small:
      if (issue.type === "array")
        message = `Array must contain ${issue.exact ? "exactly" : issue.inclusive ? `at least` : `more than`} ${issue.minimum} element(s)`;
      else if (issue.type === "string")
        message = `String must contain ${issue.exact ? "exactly" : issue.inclusive ? `at least` : `over`} ${issue.minimum} character(s)`;
      else if (issue.type === "number")
        message = `Number must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${issue.minimum}`;
      else if (issue.type === "bigint")
        message = `Number must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${issue.minimum}`;
      else if (issue.type === "date")
        message = `Date must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${new Date(Number(issue.minimum))}`;
      else
        message = "Invalid input";
      break;
    case ZodIssueCode.too_big:
      if (issue.type === "array")
        message = `Array must contain ${issue.exact ? `exactly` : issue.inclusive ? `at most` : `less than`} ${issue.maximum} element(s)`;
      else if (issue.type === "string")
        message = `String must contain ${issue.exact ? `exactly` : issue.inclusive ? `at most` : `under`} ${issue.maximum} character(s)`;
      else if (issue.type === "number")
        message = `Number must be ${issue.exact ? `exactly` : issue.inclusive ? `less than or equal to` : `less than`} ${issue.maximum}`;
      else if (issue.type === "bigint")
        message = `BigInt must be ${issue.exact ? `exactly` : issue.inclusive ? `less than or equal to` : `less than`} ${issue.maximum}`;
      else if (issue.type === "date")
        message = `Date must be ${issue.exact ? `exactly` : issue.inclusive ? `smaller than or equal to` : `smaller than`} ${new Date(Number(issue.maximum))}`;
      else
        message = "Invalid input";
      break;
    case ZodIssueCode.custom:
      message = `Invalid input`;
      break;
    case ZodIssueCode.invalid_intersection_types:
      message = `Intersection results could not be merged`;
      break;
    case ZodIssueCode.not_multiple_of:
      message = `Number must be a multiple of ${issue.multipleOf}`;
      break;
    case ZodIssueCode.not_finite:
      message = "Number must be finite";
      break;
    default:
      message = _ctx.defaultError;
      util.assertNever(issue);
  }
  return { message };
};
var en_default = errorMap;

// node_modules/zod/v3/errors.js
var overrideErrorMap = en_default;
function setErrorMap(map) {
  overrideErrorMap = map;
}
function getErrorMap() {
  return overrideErrorMap;
}

// node_modules/zod/v3/helpers/parseUtil.js
var makeIssue = (params) => {
  const { data, path: path2, errorMaps, issueData } = params;
  const fullPath = [...path2, ...issueData.path || []];
  const fullIssue = {
    ...issueData,
    path: fullPath
  };
  if (issueData.message !== void 0) {
    return {
      ...issueData,
      path: fullPath,
      message: issueData.message
    };
  }
  let errorMessage = "";
  const maps = errorMaps.filter((m) => !!m).slice().reverse();
  for (const map of maps) {
    errorMessage = map(fullIssue, { data, defaultError: errorMessage }).message;
  }
  return {
    ...issueData,
    path: fullPath,
    message: errorMessage
  };
};
var EMPTY_PATH = [];
function addIssueToContext(ctx, issueData) {
  const overrideMap = getErrorMap();
  const issue = makeIssue({
    issueData,
    data: ctx.data,
    path: ctx.path,
    errorMaps: [
      ctx.common.contextualErrorMap,
      // contextual error map is first priority
      ctx.schemaErrorMap,
      // then schema-bound map if available
      overrideMap,
      // then global override map
      overrideMap === en_default ? void 0 : en_default
      // then global default map
    ].filter((x) => !!x)
  });
  ctx.common.issues.push(issue);
}
var ParseStatus = class _ParseStatus {
  constructor() {
    this.value = "valid";
  }
  dirty() {
    if (this.value === "valid")
      this.value = "dirty";
  }
  abort() {
    if (this.value !== "aborted")
      this.value = "aborted";
  }
  static mergeArray(status, results) {
    const arrayValue = [];
    for (const s of results) {
      if (s.status === "aborted")
        return INVALID;
      if (s.status === "dirty")
        status.dirty();
      arrayValue.push(s.value);
    }
    return { status: status.value, value: arrayValue };
  }
  static async mergeObjectAsync(status, pairs) {
    const syncPairs = [];
    for (const pair of pairs) {
      const key = await pair.key;
      const value = await pair.value;
      syncPairs.push({
        key,
        value
      });
    }
    return _ParseStatus.mergeObjectSync(status, syncPairs);
  }
  static mergeObjectSync(status, pairs) {
    const finalObject = {};
    for (const pair of pairs) {
      const { key, value } = pair;
      if (key.status === "aborted")
        return INVALID;
      if (value.status === "aborted")
        return INVALID;
      if (key.status === "dirty")
        status.dirty();
      if (value.status === "dirty")
        status.dirty();
      if (key.value !== "__proto__" && (typeof value.value !== "undefined" || pair.alwaysSet)) {
        finalObject[key.value] = value.value;
      }
    }
    return { status: status.value, value: finalObject };
  }
};
var INVALID = Object.freeze({
  status: "aborted"
});
var DIRTY = (value) => ({ status: "dirty", value });
var OK = (value) => ({ status: "valid", value });
var isAborted = (x) => x.status === "aborted";
var isDirty = (x) => x.status === "dirty";
var isValid = (x) => x.status === "valid";
var isAsync = (x) => typeof Promise !== "undefined" && x instanceof Promise;

// node_modules/zod/v3/helpers/errorUtil.js
var errorUtil;
(function(errorUtil2) {
  errorUtil2.errToObj = (message) => typeof message === "string" ? { message } : message || {};
  errorUtil2.toString = (message) => typeof message === "string" ? message : message?.message;
})(errorUtil || (errorUtil = {}));

// node_modules/zod/v3/types.js
var ParseInputLazyPath = class {
  constructor(parent, value, path2, key) {
    this._cachedPath = [];
    this.parent = parent;
    this.data = value;
    this._path = path2;
    this._key = key;
  }
  get path() {
    if (!this._cachedPath.length) {
      if (Array.isArray(this._key)) {
        this._cachedPath.push(...this._path, ...this._key);
      } else {
        this._cachedPath.push(...this._path, this._key);
      }
    }
    return this._cachedPath;
  }
};
var handleResult = (ctx, result) => {
  if (isValid(result)) {
    return { success: true, data: result.value };
  } else {
    if (!ctx.common.issues.length) {
      throw new Error("Validation failed but no issues detected.");
    }
    return {
      success: false,
      get error() {
        if (this._error)
          return this._error;
        const error = new ZodError(ctx.common.issues);
        this._error = error;
        return this._error;
      }
    };
  }
};
function processCreateParams(params) {
  if (!params)
    return {};
  const { errorMap: errorMap2, invalid_type_error, required_error, description } = params;
  if (errorMap2 && (invalid_type_error || required_error)) {
    throw new Error(`Can't use "invalid_type_error" or "required_error" in conjunction with custom error map.`);
  }
  if (errorMap2)
    return { errorMap: errorMap2, description };
  const customMap = (iss, ctx) => {
    const { message } = params;
    if (iss.code === "invalid_enum_value") {
      return { message: message ?? ctx.defaultError };
    }
    if (typeof ctx.data === "undefined") {
      return { message: message ?? required_error ?? ctx.defaultError };
    }
    if (iss.code !== "invalid_type")
      return { message: ctx.defaultError };
    return { message: message ?? invalid_type_error ?? ctx.defaultError };
  };
  return { errorMap: customMap, description };
}
var ZodType = class {
  get description() {
    return this._def.description;
  }
  _getType(input) {
    return getParsedType(input.data);
  }
  _getOrReturnCtx(input, ctx) {
    return ctx || {
      common: input.parent.common,
      data: input.data,
      parsedType: getParsedType(input.data),
      schemaErrorMap: this._def.errorMap,
      path: input.path,
      parent: input.parent
    };
  }
  _processInputParams(input) {
    return {
      status: new ParseStatus(),
      ctx: {
        common: input.parent.common,
        data: input.data,
        parsedType: getParsedType(input.data),
        schemaErrorMap: this._def.errorMap,
        path: input.path,
        parent: input.parent
      }
    };
  }
  _parseSync(input) {
    const result = this._parse(input);
    if (isAsync(result)) {
      throw new Error("Synchronous parse encountered promise.");
    }
    return result;
  }
  _parseAsync(input) {
    const result = this._parse(input);
    return Promise.resolve(result);
  }
  parse(data, params) {
    const result = this.safeParse(data, params);
    if (result.success)
      return result.data;
    throw result.error;
  }
  safeParse(data, params) {
    const ctx = {
      common: {
        issues: [],
        async: params?.async ?? false,
        contextualErrorMap: params?.errorMap
      },
      path: params?.path || [],
      schemaErrorMap: this._def.errorMap,
      parent: null,
      data,
      parsedType: getParsedType(data)
    };
    const result = this._parseSync({ data, path: ctx.path, parent: ctx });
    return handleResult(ctx, result);
  }
  "~validate"(data) {
    const ctx = {
      common: {
        issues: [],
        async: !!this["~standard"].async
      },
      path: [],
      schemaErrorMap: this._def.errorMap,
      parent: null,
      data,
      parsedType: getParsedType(data)
    };
    if (!this["~standard"].async) {
      try {
        const result = this._parseSync({ data, path: [], parent: ctx });
        return isValid(result) ? {
          value: result.value
        } : {
          issues: ctx.common.issues
        };
      } catch (err) {
        if (err?.message?.toLowerCase()?.includes("encountered")) {
          this["~standard"].async = true;
        }
        ctx.common = {
          issues: [],
          async: true
        };
      }
    }
    return this._parseAsync({ data, path: [], parent: ctx }).then((result) => isValid(result) ? {
      value: result.value
    } : {
      issues: ctx.common.issues
    });
  }
  async parseAsync(data, params) {
    const result = await this.safeParseAsync(data, params);
    if (result.success)
      return result.data;
    throw result.error;
  }
  async safeParseAsync(data, params) {
    const ctx = {
      common: {
        issues: [],
        contextualErrorMap: params?.errorMap,
        async: true
      },
      path: params?.path || [],
      schemaErrorMap: this._def.errorMap,
      parent: null,
      data,
      parsedType: getParsedType(data)
    };
    const maybeAsyncResult = this._parse({ data, path: ctx.path, parent: ctx });
    const result = await (isAsync(maybeAsyncResult) ? maybeAsyncResult : Promise.resolve(maybeAsyncResult));
    return handleResult(ctx, result);
  }
  refine(check, message) {
    const getIssueProperties = (val) => {
      if (typeof message === "string" || typeof message === "undefined") {
        return { message };
      } else if (typeof message === "function") {
        return message(val);
      } else {
        return message;
      }
    };
    return this._refinement((val, ctx) => {
      const result = check(val);
      const setError = () => ctx.addIssue({
        code: ZodIssueCode.custom,
        ...getIssueProperties(val)
      });
      if (typeof Promise !== "undefined" && result instanceof Promise) {
        return result.then((data) => {
          if (!data) {
            setError();
            return false;
          } else {
            return true;
          }
        });
      }
      if (!result) {
        setError();
        return false;
      } else {
        return true;
      }
    });
  }
  refinement(check, refinementData) {
    return this._refinement((val, ctx) => {
      if (!check(val)) {
        ctx.addIssue(typeof refinementData === "function" ? refinementData(val, ctx) : refinementData);
        return false;
      } else {
        return true;
      }
    });
  }
  _refinement(refinement) {
    return new ZodEffects({
      schema: this,
      typeName: ZodFirstPartyTypeKind.ZodEffects,
      effect: { type: "refinement", refinement }
    });
  }
  superRefine(refinement) {
    return this._refinement(refinement);
  }
  constructor(def) {
    this.spa = this.safeParseAsync;
    this._def = def;
    this.parse = this.parse.bind(this);
    this.safeParse = this.safeParse.bind(this);
    this.parseAsync = this.parseAsync.bind(this);
    this.safeParseAsync = this.safeParseAsync.bind(this);
    this.spa = this.spa.bind(this);
    this.refine = this.refine.bind(this);
    this.refinement = this.refinement.bind(this);
    this.superRefine = this.superRefine.bind(this);
    this.optional = this.optional.bind(this);
    this.nullable = this.nullable.bind(this);
    this.nullish = this.nullish.bind(this);
    this.array = this.array.bind(this);
    this.promise = this.promise.bind(this);
    this.or = this.or.bind(this);
    this.and = this.and.bind(this);
    this.transform = this.transform.bind(this);
    this.brand = this.brand.bind(this);
    this.default = this.default.bind(this);
    this.catch = this.catch.bind(this);
    this.describe = this.describe.bind(this);
    this.pipe = this.pipe.bind(this);
    this.readonly = this.readonly.bind(this);
    this.isNullable = this.isNullable.bind(this);
    this.isOptional = this.isOptional.bind(this);
    this["~standard"] = {
      version: 1,
      vendor: "zod",
      validate: (data) => this["~validate"](data)
    };
  }
  optional() {
    return ZodOptional.create(this, this._def);
  }
  nullable() {
    return ZodNullable.create(this, this._def);
  }
  nullish() {
    return this.nullable().optional();
  }
  array() {
    return ZodArray.create(this);
  }
  promise() {
    return ZodPromise.create(this, this._def);
  }
  or(option) {
    return ZodUnion.create([this, option], this._def);
  }
  and(incoming) {
    return ZodIntersection.create(this, incoming, this._def);
  }
  transform(transform) {
    return new ZodEffects({
      ...processCreateParams(this._def),
      schema: this,
      typeName: ZodFirstPartyTypeKind.ZodEffects,
      effect: { type: "transform", transform }
    });
  }
  default(def) {
    const defaultValueFunc = typeof def === "function" ? def : () => def;
    return new ZodDefault({
      ...processCreateParams(this._def),
      innerType: this,
      defaultValue: defaultValueFunc,
      typeName: ZodFirstPartyTypeKind.ZodDefault
    });
  }
  brand() {
    return new ZodBranded({
      typeName: ZodFirstPartyTypeKind.ZodBranded,
      type: this,
      ...processCreateParams(this._def)
    });
  }
  catch(def) {
    const catchValueFunc = typeof def === "function" ? def : () => def;
    return new ZodCatch({
      ...processCreateParams(this._def),
      innerType: this,
      catchValue: catchValueFunc,
      typeName: ZodFirstPartyTypeKind.ZodCatch
    });
  }
  describe(description) {
    const This = this.constructor;
    return new This({
      ...this._def,
      description
    });
  }
  pipe(target) {
    return ZodPipeline.create(this, target);
  }
  readonly() {
    return ZodReadonly.create(this);
  }
  isOptional() {
    return this.safeParse(void 0).success;
  }
  isNullable() {
    return this.safeParse(null).success;
  }
};
var cuidRegex = /^c[^\s-]{8,}$/i;
var cuid2Regex = /^[0-9a-z]+$/;
var ulidRegex = /^[0-9A-HJKMNP-TV-Z]{26}$/i;
var uuidRegex = /^[0-9a-fA-F]{8}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{12}$/i;
var nanoidRegex = /^[a-z0-9_-]{21}$/i;
var jwtRegex = /^[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]*$/;
var durationRegex = /^[-+]?P(?!$)(?:(?:[-+]?\d+Y)|(?:[-+]?\d+[.,]\d+Y$))?(?:(?:[-+]?\d+M)|(?:[-+]?\d+[.,]\d+M$))?(?:(?:[-+]?\d+W)|(?:[-+]?\d+[.,]\d+W$))?(?:(?:[-+]?\d+D)|(?:[-+]?\d+[.,]\d+D$))?(?:T(?=[\d+-])(?:(?:[-+]?\d+H)|(?:[-+]?\d+[.,]\d+H$))?(?:(?:[-+]?\d+M)|(?:[-+]?\d+[.,]\d+M$))?(?:[-+]?\d+(?:[.,]\d+)?S)?)??$/;
var emailRegex = /^(?!\.)(?!.*\.\.)([A-Z0-9_'+\-\.]*)[A-Z0-9_+-]@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$/i;
var _emojiRegex = `^(\\p{Extended_Pictographic}|\\p{Emoji_Component})+$`;
var emojiRegex;
var ipv4Regex = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/;
var ipv4CidrRegex = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/(3[0-2]|[12]?[0-9])$/;
var ipv6Regex = /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))$/;
var ipv6CidrRegex = /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/;
var base64Regex = /^([0-9a-zA-Z+/]{4})*(([0-9a-zA-Z+/]{2}==)|([0-9a-zA-Z+/]{3}=))?$/;
var base64urlRegex = /^([0-9a-zA-Z-_]{4})*(([0-9a-zA-Z-_]{2}(==)?)|([0-9a-zA-Z-_]{3}(=)?))?$/;
var dateRegexSource = `((\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-((0[13578]|1[02])-(0[1-9]|[12]\\d|3[01])|(0[469]|11)-(0[1-9]|[12]\\d|30)|(02)-(0[1-9]|1\\d|2[0-8])))`;
var dateRegex = new RegExp(`^${dateRegexSource}$`);
function timeRegexSource(args) {
  let secondsRegexSource = `[0-5]\\d`;
  if (args.precision) {
    secondsRegexSource = `${secondsRegexSource}\\.\\d{${args.precision}}`;
  } else if (args.precision == null) {
    secondsRegexSource = `${secondsRegexSource}(\\.\\d+)?`;
  }
  const secondsQuantifier = args.precision ? "+" : "?";
  return `([01]\\d|2[0-3]):[0-5]\\d(:${secondsRegexSource})${secondsQuantifier}`;
}
function timeRegex(args) {
  return new RegExp(`^${timeRegexSource(args)}$`);
}
function datetimeRegex(args) {
  let regex = `${dateRegexSource}T${timeRegexSource(args)}`;
  const opts = [];
  opts.push(args.local ? `Z?` : `Z`);
  if (args.offset)
    opts.push(`([+-]\\d{2}:?\\d{2})`);
  regex = `${regex}(${opts.join("|")})`;
  return new RegExp(`^${regex}$`);
}
function isValidIP(ip, version) {
  if ((version === "v4" || !version) && ipv4Regex.test(ip)) {
    return true;
  }
  if ((version === "v6" || !version) && ipv6Regex.test(ip)) {
    return true;
  }
  return false;
}
function isValidJWT(jwt, alg) {
  if (!jwtRegex.test(jwt))
    return false;
  try {
    const [header] = jwt.split(".");
    if (!header)
      return false;
    const base64 = header.replace(/-/g, "+").replace(/_/g, "/").padEnd(header.length + (4 - header.length % 4) % 4, "=");
    const decoded = JSON.parse(atob(base64));
    if (typeof decoded !== "object" || decoded === null)
      return false;
    if ("typ" in decoded && decoded?.typ !== "JWT")
      return false;
    if (!decoded.alg)
      return false;
    if (alg && decoded.alg !== alg)
      return false;
    return true;
  } catch {
    return false;
  }
}
function isValidCidr(ip, version) {
  if ((version === "v4" || !version) && ipv4CidrRegex.test(ip)) {
    return true;
  }
  if ((version === "v6" || !version) && ipv6CidrRegex.test(ip)) {
    return true;
  }
  return false;
}
var ZodString = class _ZodString extends ZodType {
  _parse(input) {
    if (this._def.coerce) {
      input.data = String(input.data);
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.string) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.string,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    const status = new ParseStatus();
    let ctx = void 0;
    for (const check of this._def.checks) {
      if (check.kind === "min") {
        if (input.data.length < check.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            minimum: check.value,
            type: "string",
            inclusive: true,
            exact: false,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "max") {
        if (input.data.length > check.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            maximum: check.value,
            type: "string",
            inclusive: true,
            exact: false,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "length") {
        const tooBig = input.data.length > check.value;
        const tooSmall = input.data.length < check.value;
        if (tooBig || tooSmall) {
          ctx = this._getOrReturnCtx(input, ctx);
          if (tooBig) {
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_big,
              maximum: check.value,
              type: "string",
              inclusive: true,
              exact: true,
              message: check.message
            });
          } else if (tooSmall) {
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_small,
              minimum: check.value,
              type: "string",
              inclusive: true,
              exact: true,
              message: check.message
            });
          }
          status.dirty();
        }
      } else if (check.kind === "email") {
        if (!emailRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "email",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "emoji") {
        if (!emojiRegex) {
          emojiRegex = new RegExp(_emojiRegex, "u");
        }
        if (!emojiRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "emoji",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "uuid") {
        if (!uuidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "uuid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "nanoid") {
        if (!nanoidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "nanoid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "cuid") {
        if (!cuidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "cuid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "cuid2") {
        if (!cuid2Regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "cuid2",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "ulid") {
        if (!ulidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "ulid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "url") {
        try {
          new URL(input.data);
        } catch {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "url",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "regex") {
        check.regex.lastIndex = 0;
        const testResult = check.regex.test(input.data);
        if (!testResult) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "regex",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "trim") {
        input.data = input.data.trim();
      } else if (check.kind === "includes") {
        if (!input.data.includes(check.value, check.position)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: { includes: check.value, position: check.position },
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "toLowerCase") {
        input.data = input.data.toLowerCase();
      } else if (check.kind === "toUpperCase") {
        input.data = input.data.toUpperCase();
      } else if (check.kind === "startsWith") {
        if (!input.data.startsWith(check.value)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: { startsWith: check.value },
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "endsWith") {
        if (!input.data.endsWith(check.value)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: { endsWith: check.value },
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "datetime") {
        const regex = datetimeRegex(check);
        if (!regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: "datetime",
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "date") {
        const regex = dateRegex;
        if (!regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: "date",
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "time") {
        const regex = timeRegex(check);
        if (!regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: "time",
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "duration") {
        if (!durationRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "duration",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "ip") {
        if (!isValidIP(input.data, check.version)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "ip",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "jwt") {
        if (!isValidJWT(input.data, check.alg)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "jwt",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "cidr") {
        if (!isValidCidr(input.data, check.version)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "cidr",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "base64") {
        if (!base64Regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "base64",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "base64url") {
        if (!base64urlRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "base64url",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else {
        util.assertNever(check);
      }
    }
    return { status: status.value, value: input.data };
  }
  _regex(regex, validation, message) {
    return this.refinement((data) => regex.test(data), {
      validation,
      code: ZodIssueCode.invalid_string,
      ...errorUtil.errToObj(message)
    });
  }
  _addCheck(check) {
    return new _ZodString({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  email(message) {
    return this._addCheck({ kind: "email", ...errorUtil.errToObj(message) });
  }
  url(message) {
    return this._addCheck({ kind: "url", ...errorUtil.errToObj(message) });
  }
  emoji(message) {
    return this._addCheck({ kind: "emoji", ...errorUtil.errToObj(message) });
  }
  uuid(message) {
    return this._addCheck({ kind: "uuid", ...errorUtil.errToObj(message) });
  }
  nanoid(message) {
    return this._addCheck({ kind: "nanoid", ...errorUtil.errToObj(message) });
  }
  cuid(message) {
    return this._addCheck({ kind: "cuid", ...errorUtil.errToObj(message) });
  }
  cuid2(message) {
    return this._addCheck({ kind: "cuid2", ...errorUtil.errToObj(message) });
  }
  ulid(message) {
    return this._addCheck({ kind: "ulid", ...errorUtil.errToObj(message) });
  }
  base64(message) {
    return this._addCheck({ kind: "base64", ...errorUtil.errToObj(message) });
  }
  base64url(message) {
    return this._addCheck({
      kind: "base64url",
      ...errorUtil.errToObj(message)
    });
  }
  jwt(options) {
    return this._addCheck({ kind: "jwt", ...errorUtil.errToObj(options) });
  }
  ip(options) {
    return this._addCheck({ kind: "ip", ...errorUtil.errToObj(options) });
  }
  cidr(options) {
    return this._addCheck({ kind: "cidr", ...errorUtil.errToObj(options) });
  }
  datetime(options) {
    if (typeof options === "string") {
      return this._addCheck({
        kind: "datetime",
        precision: null,
        offset: false,
        local: false,
        message: options
      });
    }
    return this._addCheck({
      kind: "datetime",
      precision: typeof options?.precision === "undefined" ? null : options?.precision,
      offset: options?.offset ?? false,
      local: options?.local ?? false,
      ...errorUtil.errToObj(options?.message)
    });
  }
  date(message) {
    return this._addCheck({ kind: "date", message });
  }
  time(options) {
    if (typeof options === "string") {
      return this._addCheck({
        kind: "time",
        precision: null,
        message: options
      });
    }
    return this._addCheck({
      kind: "time",
      precision: typeof options?.precision === "undefined" ? null : options?.precision,
      ...errorUtil.errToObj(options?.message)
    });
  }
  duration(message) {
    return this._addCheck({ kind: "duration", ...errorUtil.errToObj(message) });
  }
  regex(regex, message) {
    return this._addCheck({
      kind: "regex",
      regex,
      ...errorUtil.errToObj(message)
    });
  }
  includes(value, options) {
    return this._addCheck({
      kind: "includes",
      value,
      position: options?.position,
      ...errorUtil.errToObj(options?.message)
    });
  }
  startsWith(value, message) {
    return this._addCheck({
      kind: "startsWith",
      value,
      ...errorUtil.errToObj(message)
    });
  }
  endsWith(value, message) {
    return this._addCheck({
      kind: "endsWith",
      value,
      ...errorUtil.errToObj(message)
    });
  }
  min(minLength, message) {
    return this._addCheck({
      kind: "min",
      value: minLength,
      ...errorUtil.errToObj(message)
    });
  }
  max(maxLength, message) {
    return this._addCheck({
      kind: "max",
      value: maxLength,
      ...errorUtil.errToObj(message)
    });
  }
  length(len, message) {
    return this._addCheck({
      kind: "length",
      value: len,
      ...errorUtil.errToObj(message)
    });
  }
  /**
   * Equivalent to `.min(1)`
   */
  nonempty(message) {
    return this.min(1, errorUtil.errToObj(message));
  }
  trim() {
    return new _ZodString({
      ...this._def,
      checks: [...this._def.checks, { kind: "trim" }]
    });
  }
  toLowerCase() {
    return new _ZodString({
      ...this._def,
      checks: [...this._def.checks, { kind: "toLowerCase" }]
    });
  }
  toUpperCase() {
    return new _ZodString({
      ...this._def,
      checks: [...this._def.checks, { kind: "toUpperCase" }]
    });
  }
  get isDatetime() {
    return !!this._def.checks.find((ch) => ch.kind === "datetime");
  }
  get isDate() {
    return !!this._def.checks.find((ch) => ch.kind === "date");
  }
  get isTime() {
    return !!this._def.checks.find((ch) => ch.kind === "time");
  }
  get isDuration() {
    return !!this._def.checks.find((ch) => ch.kind === "duration");
  }
  get isEmail() {
    return !!this._def.checks.find((ch) => ch.kind === "email");
  }
  get isURL() {
    return !!this._def.checks.find((ch) => ch.kind === "url");
  }
  get isEmoji() {
    return !!this._def.checks.find((ch) => ch.kind === "emoji");
  }
  get isUUID() {
    return !!this._def.checks.find((ch) => ch.kind === "uuid");
  }
  get isNANOID() {
    return !!this._def.checks.find((ch) => ch.kind === "nanoid");
  }
  get isCUID() {
    return !!this._def.checks.find((ch) => ch.kind === "cuid");
  }
  get isCUID2() {
    return !!this._def.checks.find((ch) => ch.kind === "cuid2");
  }
  get isULID() {
    return !!this._def.checks.find((ch) => ch.kind === "ulid");
  }
  get isIP() {
    return !!this._def.checks.find((ch) => ch.kind === "ip");
  }
  get isCIDR() {
    return !!this._def.checks.find((ch) => ch.kind === "cidr");
  }
  get isBase64() {
    return !!this._def.checks.find((ch) => ch.kind === "base64");
  }
  get isBase64url() {
    return !!this._def.checks.find((ch) => ch.kind === "base64url");
  }
  get minLength() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min;
  }
  get maxLength() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max;
  }
};
ZodString.create = (params) => {
  return new ZodString({
    checks: [],
    typeName: ZodFirstPartyTypeKind.ZodString,
    coerce: params?.coerce ?? false,
    ...processCreateParams(params)
  });
};
function floatSafeRemainder(val, step) {
  const valDecCount = (val.toString().split(".")[1] || "").length;
  const stepDecCount = (step.toString().split(".")[1] || "").length;
  const decCount = valDecCount > stepDecCount ? valDecCount : stepDecCount;
  const valInt = Number.parseInt(val.toFixed(decCount).replace(".", ""));
  const stepInt = Number.parseInt(step.toFixed(decCount).replace(".", ""));
  return valInt % stepInt / 10 ** decCount;
}
var ZodNumber = class _ZodNumber extends ZodType {
  constructor() {
    super(...arguments);
    this.min = this.gte;
    this.max = this.lte;
    this.step = this.multipleOf;
  }
  _parse(input) {
    if (this._def.coerce) {
      input.data = Number(input.data);
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.number) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.number,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    let ctx = void 0;
    const status = new ParseStatus();
    for (const check of this._def.checks) {
      if (check.kind === "int") {
        if (!util.isInteger(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_type,
            expected: "integer",
            received: "float",
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "min") {
        const tooSmall = check.inclusive ? input.data < check.value : input.data <= check.value;
        if (tooSmall) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            minimum: check.value,
            type: "number",
            inclusive: check.inclusive,
            exact: false,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "max") {
        const tooBig = check.inclusive ? input.data > check.value : input.data >= check.value;
        if (tooBig) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            maximum: check.value,
            type: "number",
            inclusive: check.inclusive,
            exact: false,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "multipleOf") {
        if (floatSafeRemainder(input.data, check.value) !== 0) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.not_multiple_of,
            multipleOf: check.value,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "finite") {
        if (!Number.isFinite(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.not_finite,
            message: check.message
          });
          status.dirty();
        }
      } else {
        util.assertNever(check);
      }
    }
    return { status: status.value, value: input.data };
  }
  gte(value, message) {
    return this.setLimit("min", value, true, errorUtil.toString(message));
  }
  gt(value, message) {
    return this.setLimit("min", value, false, errorUtil.toString(message));
  }
  lte(value, message) {
    return this.setLimit("max", value, true, errorUtil.toString(message));
  }
  lt(value, message) {
    return this.setLimit("max", value, false, errorUtil.toString(message));
  }
  setLimit(kind, value, inclusive, message) {
    return new _ZodNumber({
      ...this._def,
      checks: [
        ...this._def.checks,
        {
          kind,
          value,
          inclusive,
          message: errorUtil.toString(message)
        }
      ]
    });
  }
  _addCheck(check) {
    return new _ZodNumber({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  int(message) {
    return this._addCheck({
      kind: "int",
      message: errorUtil.toString(message)
    });
  }
  positive(message) {
    return this._addCheck({
      kind: "min",
      value: 0,
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  negative(message) {
    return this._addCheck({
      kind: "max",
      value: 0,
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  nonpositive(message) {
    return this._addCheck({
      kind: "max",
      value: 0,
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  nonnegative(message) {
    return this._addCheck({
      kind: "min",
      value: 0,
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  multipleOf(value, message) {
    return this._addCheck({
      kind: "multipleOf",
      value,
      message: errorUtil.toString(message)
    });
  }
  finite(message) {
    return this._addCheck({
      kind: "finite",
      message: errorUtil.toString(message)
    });
  }
  safe(message) {
    return this._addCheck({
      kind: "min",
      inclusive: true,
      value: Number.MIN_SAFE_INTEGER,
      message: errorUtil.toString(message)
    })._addCheck({
      kind: "max",
      inclusive: true,
      value: Number.MAX_SAFE_INTEGER,
      message: errorUtil.toString(message)
    });
  }
  get minValue() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min;
  }
  get maxValue() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max;
  }
  get isInt() {
    return !!this._def.checks.find((ch) => ch.kind === "int" || ch.kind === "multipleOf" && util.isInteger(ch.value));
  }
  get isFinite() {
    let max = null;
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "finite" || ch.kind === "int" || ch.kind === "multipleOf") {
        return true;
      } else if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      } else if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return Number.isFinite(min) && Number.isFinite(max);
  }
};
ZodNumber.create = (params) => {
  return new ZodNumber({
    checks: [],
    typeName: ZodFirstPartyTypeKind.ZodNumber,
    coerce: params?.coerce || false,
    ...processCreateParams(params)
  });
};
var ZodBigInt = class _ZodBigInt extends ZodType {
  constructor() {
    super(...arguments);
    this.min = this.gte;
    this.max = this.lte;
  }
  _parse(input) {
    if (this._def.coerce) {
      try {
        input.data = BigInt(input.data);
      } catch {
        return this._getInvalidInput(input);
      }
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.bigint) {
      return this._getInvalidInput(input);
    }
    let ctx = void 0;
    const status = new ParseStatus();
    for (const check of this._def.checks) {
      if (check.kind === "min") {
        const tooSmall = check.inclusive ? input.data < check.value : input.data <= check.value;
        if (tooSmall) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            type: "bigint",
            minimum: check.value,
            inclusive: check.inclusive,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "max") {
        const tooBig = check.inclusive ? input.data > check.value : input.data >= check.value;
        if (tooBig) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            type: "bigint",
            maximum: check.value,
            inclusive: check.inclusive,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "multipleOf") {
        if (input.data % check.value !== BigInt(0)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.not_multiple_of,
            multipleOf: check.value,
            message: check.message
          });
          status.dirty();
        }
      } else {
        util.assertNever(check);
      }
    }
    return { status: status.value, value: input.data };
  }
  _getInvalidInput(input) {
    const ctx = this._getOrReturnCtx(input);
    addIssueToContext(ctx, {
      code: ZodIssueCode.invalid_type,
      expected: ZodParsedType.bigint,
      received: ctx.parsedType
    });
    return INVALID;
  }
  gte(value, message) {
    return this.setLimit("min", value, true, errorUtil.toString(message));
  }
  gt(value, message) {
    return this.setLimit("min", value, false, errorUtil.toString(message));
  }
  lte(value, message) {
    return this.setLimit("max", value, true, errorUtil.toString(message));
  }
  lt(value, message) {
    return this.setLimit("max", value, false, errorUtil.toString(message));
  }
  setLimit(kind, value, inclusive, message) {
    return new _ZodBigInt({
      ...this._def,
      checks: [
        ...this._def.checks,
        {
          kind,
          value,
          inclusive,
          message: errorUtil.toString(message)
        }
      ]
    });
  }
  _addCheck(check) {
    return new _ZodBigInt({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  positive(message) {
    return this._addCheck({
      kind: "min",
      value: BigInt(0),
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  negative(message) {
    return this._addCheck({
      kind: "max",
      value: BigInt(0),
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  nonpositive(message) {
    return this._addCheck({
      kind: "max",
      value: BigInt(0),
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  nonnegative(message) {
    return this._addCheck({
      kind: "min",
      value: BigInt(0),
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  multipleOf(value, message) {
    return this._addCheck({
      kind: "multipleOf",
      value,
      message: errorUtil.toString(message)
    });
  }
  get minValue() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min;
  }
  get maxValue() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max;
  }
};
ZodBigInt.create = (params) => {
  return new ZodBigInt({
    checks: [],
    typeName: ZodFirstPartyTypeKind.ZodBigInt,
    coerce: params?.coerce ?? false,
    ...processCreateParams(params)
  });
};
var ZodBoolean = class extends ZodType {
  _parse(input) {
    if (this._def.coerce) {
      input.data = Boolean(input.data);
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.boolean) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.boolean,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodBoolean.create = (params) => {
  return new ZodBoolean({
    typeName: ZodFirstPartyTypeKind.ZodBoolean,
    coerce: params?.coerce || false,
    ...processCreateParams(params)
  });
};
var ZodDate = class _ZodDate extends ZodType {
  _parse(input) {
    if (this._def.coerce) {
      input.data = new Date(input.data);
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.date) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.date,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    if (Number.isNaN(input.data.getTime())) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_date
      });
      return INVALID;
    }
    const status = new ParseStatus();
    let ctx = void 0;
    for (const check of this._def.checks) {
      if (check.kind === "min") {
        if (input.data.getTime() < check.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            message: check.message,
            inclusive: true,
            exact: false,
            minimum: check.value,
            type: "date"
          });
          status.dirty();
        }
      } else if (check.kind === "max") {
        if (input.data.getTime() > check.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            message: check.message,
            inclusive: true,
            exact: false,
            maximum: check.value,
            type: "date"
          });
          status.dirty();
        }
      } else {
        util.assertNever(check);
      }
    }
    return {
      status: status.value,
      value: new Date(input.data.getTime())
    };
  }
  _addCheck(check) {
    return new _ZodDate({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  min(minDate, message) {
    return this._addCheck({
      kind: "min",
      value: minDate.getTime(),
      message: errorUtil.toString(message)
    });
  }
  max(maxDate, message) {
    return this._addCheck({
      kind: "max",
      value: maxDate.getTime(),
      message: errorUtil.toString(message)
    });
  }
  get minDate() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min != null ? new Date(min) : null;
  }
  get maxDate() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max != null ? new Date(max) : null;
  }
};
ZodDate.create = (params) => {
  return new ZodDate({
    checks: [],
    coerce: params?.coerce || false,
    typeName: ZodFirstPartyTypeKind.ZodDate,
    ...processCreateParams(params)
  });
};
var ZodSymbol = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.symbol) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.symbol,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodSymbol.create = (params) => {
  return new ZodSymbol({
    typeName: ZodFirstPartyTypeKind.ZodSymbol,
    ...processCreateParams(params)
  });
};
var ZodUndefined = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.undefined) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.undefined,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodUndefined.create = (params) => {
  return new ZodUndefined({
    typeName: ZodFirstPartyTypeKind.ZodUndefined,
    ...processCreateParams(params)
  });
};
var ZodNull = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.null) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.null,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodNull.create = (params) => {
  return new ZodNull({
    typeName: ZodFirstPartyTypeKind.ZodNull,
    ...processCreateParams(params)
  });
};
var ZodAny = class extends ZodType {
  constructor() {
    super(...arguments);
    this._any = true;
  }
  _parse(input) {
    return OK(input.data);
  }
};
ZodAny.create = (params) => {
  return new ZodAny({
    typeName: ZodFirstPartyTypeKind.ZodAny,
    ...processCreateParams(params)
  });
};
var ZodUnknown = class extends ZodType {
  constructor() {
    super(...arguments);
    this._unknown = true;
  }
  _parse(input) {
    return OK(input.data);
  }
};
ZodUnknown.create = (params) => {
  return new ZodUnknown({
    typeName: ZodFirstPartyTypeKind.ZodUnknown,
    ...processCreateParams(params)
  });
};
var ZodNever = class extends ZodType {
  _parse(input) {
    const ctx = this._getOrReturnCtx(input);
    addIssueToContext(ctx, {
      code: ZodIssueCode.invalid_type,
      expected: ZodParsedType.never,
      received: ctx.parsedType
    });
    return INVALID;
  }
};
ZodNever.create = (params) => {
  return new ZodNever({
    typeName: ZodFirstPartyTypeKind.ZodNever,
    ...processCreateParams(params)
  });
};
var ZodVoid = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.undefined) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.void,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodVoid.create = (params) => {
  return new ZodVoid({
    typeName: ZodFirstPartyTypeKind.ZodVoid,
    ...processCreateParams(params)
  });
};
var ZodArray = class _ZodArray extends ZodType {
  _parse(input) {
    const { ctx, status } = this._processInputParams(input);
    const def = this._def;
    if (ctx.parsedType !== ZodParsedType.array) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.array,
        received: ctx.parsedType
      });
      return INVALID;
    }
    if (def.exactLength !== null) {
      const tooBig = ctx.data.length > def.exactLength.value;
      const tooSmall = ctx.data.length < def.exactLength.value;
      if (tooBig || tooSmall) {
        addIssueToContext(ctx, {
          code: tooBig ? ZodIssueCode.too_big : ZodIssueCode.too_small,
          minimum: tooSmall ? def.exactLength.value : void 0,
          maximum: tooBig ? def.exactLength.value : void 0,
          type: "array",
          inclusive: true,
          exact: true,
          message: def.exactLength.message
        });
        status.dirty();
      }
    }
    if (def.minLength !== null) {
      if (ctx.data.length < def.minLength.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_small,
          minimum: def.minLength.value,
          type: "array",
          inclusive: true,
          exact: false,
          message: def.minLength.message
        });
        status.dirty();
      }
    }
    if (def.maxLength !== null) {
      if (ctx.data.length > def.maxLength.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_big,
          maximum: def.maxLength.value,
          type: "array",
          inclusive: true,
          exact: false,
          message: def.maxLength.message
        });
        status.dirty();
      }
    }
    if (ctx.common.async) {
      return Promise.all([...ctx.data].map((item, i) => {
        return def.type._parseAsync(new ParseInputLazyPath(ctx, item, ctx.path, i));
      })).then((result2) => {
        return ParseStatus.mergeArray(status, result2);
      });
    }
    const result = [...ctx.data].map((item, i) => {
      return def.type._parseSync(new ParseInputLazyPath(ctx, item, ctx.path, i));
    });
    return ParseStatus.mergeArray(status, result);
  }
  get element() {
    return this._def.type;
  }
  min(minLength, message) {
    return new _ZodArray({
      ...this._def,
      minLength: { value: minLength, message: errorUtil.toString(message) }
    });
  }
  max(maxLength, message) {
    return new _ZodArray({
      ...this._def,
      maxLength: { value: maxLength, message: errorUtil.toString(message) }
    });
  }
  length(len, message) {
    return new _ZodArray({
      ...this._def,
      exactLength: { value: len, message: errorUtil.toString(message) }
    });
  }
  nonempty(message) {
    return this.min(1, message);
  }
};
ZodArray.create = (schema, params) => {
  return new ZodArray({
    type: schema,
    minLength: null,
    maxLength: null,
    exactLength: null,
    typeName: ZodFirstPartyTypeKind.ZodArray,
    ...processCreateParams(params)
  });
};
function deepPartialify(schema) {
  if (schema instanceof ZodObject) {
    const newShape = {};
    for (const key in schema.shape) {
      const fieldSchema = schema.shape[key];
      newShape[key] = ZodOptional.create(deepPartialify(fieldSchema));
    }
    return new ZodObject({
      ...schema._def,
      shape: () => newShape
    });
  } else if (schema instanceof ZodArray) {
    return new ZodArray({
      ...schema._def,
      type: deepPartialify(schema.element)
    });
  } else if (schema instanceof ZodOptional) {
    return ZodOptional.create(deepPartialify(schema.unwrap()));
  } else if (schema instanceof ZodNullable) {
    return ZodNullable.create(deepPartialify(schema.unwrap()));
  } else if (schema instanceof ZodTuple) {
    return ZodTuple.create(schema.items.map((item) => deepPartialify(item)));
  } else {
    return schema;
  }
}
var ZodObject = class _ZodObject extends ZodType {
  constructor() {
    super(...arguments);
    this._cached = null;
    this.nonstrict = this.passthrough;
    this.augment = this.extend;
  }
  _getCached() {
    if (this._cached !== null)
      return this._cached;
    const shape = this._def.shape();
    const keys = util.objectKeys(shape);
    this._cached = { shape, keys };
    return this._cached;
  }
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.object) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.object,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    const { status, ctx } = this._processInputParams(input);
    const { shape, keys: shapeKeys } = this._getCached();
    const extraKeys = [];
    if (!(this._def.catchall instanceof ZodNever && this._def.unknownKeys === "strip")) {
      for (const key in ctx.data) {
        if (!shapeKeys.includes(key)) {
          extraKeys.push(key);
        }
      }
    }
    const pairs = [];
    for (const key of shapeKeys) {
      const keyValidator = shape[key];
      const value = ctx.data[key];
      pairs.push({
        key: { status: "valid", value: key },
        value: keyValidator._parse(new ParseInputLazyPath(ctx, value, ctx.path, key)),
        alwaysSet: key in ctx.data
      });
    }
    if (this._def.catchall instanceof ZodNever) {
      const unknownKeys = this._def.unknownKeys;
      if (unknownKeys === "passthrough") {
        for (const key of extraKeys) {
          pairs.push({
            key: { status: "valid", value: key },
            value: { status: "valid", value: ctx.data[key] }
          });
        }
      } else if (unknownKeys === "strict") {
        if (extraKeys.length > 0) {
          addIssueToContext(ctx, {
            code: ZodIssueCode.unrecognized_keys,
            keys: extraKeys
          });
          status.dirty();
        }
      } else if (unknownKeys === "strip") {
      } else {
        throw new Error(`Internal ZodObject error: invalid unknownKeys value.`);
      }
    } else {
      const catchall = this._def.catchall;
      for (const key of extraKeys) {
        const value = ctx.data[key];
        pairs.push({
          key: { status: "valid", value: key },
          value: catchall._parse(
            new ParseInputLazyPath(ctx, value, ctx.path, key)
            //, ctx.child(key), value, getParsedType(value)
          ),
          alwaysSet: key in ctx.data
        });
      }
    }
    if (ctx.common.async) {
      return Promise.resolve().then(async () => {
        const syncPairs = [];
        for (const pair of pairs) {
          const key = await pair.key;
          const value = await pair.value;
          syncPairs.push({
            key,
            value,
            alwaysSet: pair.alwaysSet
          });
        }
        return syncPairs;
      }).then((syncPairs) => {
        return ParseStatus.mergeObjectSync(status, syncPairs);
      });
    } else {
      return ParseStatus.mergeObjectSync(status, pairs);
    }
  }
  get shape() {
    return this._def.shape();
  }
  strict(message) {
    errorUtil.errToObj;
    return new _ZodObject({
      ...this._def,
      unknownKeys: "strict",
      ...message !== void 0 ? {
        errorMap: (issue, ctx) => {
          const defaultError = this._def.errorMap?.(issue, ctx).message ?? ctx.defaultError;
          if (issue.code === "unrecognized_keys")
            return {
              message: errorUtil.errToObj(message).message ?? defaultError
            };
          return {
            message: defaultError
          };
        }
      } : {}
    });
  }
  strip() {
    return new _ZodObject({
      ...this._def,
      unknownKeys: "strip"
    });
  }
  passthrough() {
    return new _ZodObject({
      ...this._def,
      unknownKeys: "passthrough"
    });
  }
  // const AugmentFactory =
  //   <Def extends ZodObjectDef>(def: Def) =>
  //   <Augmentation extends ZodRawShape>(
  //     augmentation: Augmentation
  //   ): ZodObject<
  //     extendShape<ReturnType<Def["shape"]>, Augmentation>,
  //     Def["unknownKeys"],
  //     Def["catchall"]
  //   > => {
  //     return new ZodObject({
  //       ...def,
  //       shape: () => ({
  //         ...def.shape(),
  //         ...augmentation,
  //       }),
  //     }) as any;
  //   };
  extend(augmentation) {
    return new _ZodObject({
      ...this._def,
      shape: () => ({
        ...this._def.shape(),
        ...augmentation
      })
    });
  }
  /**
   * Prior to zod@1.0.12 there was a bug in the
   * inferred type of merged objects. Please
   * upgrade if you are experiencing issues.
   */
  merge(merging) {
    const merged = new _ZodObject({
      unknownKeys: merging._def.unknownKeys,
      catchall: merging._def.catchall,
      shape: () => ({
        ...this._def.shape(),
        ...merging._def.shape()
      }),
      typeName: ZodFirstPartyTypeKind.ZodObject
    });
    return merged;
  }
  // merge<
  //   Incoming extends AnyZodObject,
  //   Augmentation extends Incoming["shape"],
  //   NewOutput extends {
  //     [k in keyof Augmentation | keyof Output]: k extends keyof Augmentation
  //       ? Augmentation[k]["_output"]
  //       : k extends keyof Output
  //       ? Output[k]
  //       : never;
  //   },
  //   NewInput extends {
  //     [k in keyof Augmentation | keyof Input]: k extends keyof Augmentation
  //       ? Augmentation[k]["_input"]
  //       : k extends keyof Input
  //       ? Input[k]
  //       : never;
  //   }
  // >(
  //   merging: Incoming
  // ): ZodObject<
  //   extendShape<T, ReturnType<Incoming["_def"]["shape"]>>,
  //   Incoming["_def"]["unknownKeys"],
  //   Incoming["_def"]["catchall"],
  //   NewOutput,
  //   NewInput
  // > {
  //   const merged: any = new ZodObject({
  //     unknownKeys: merging._def.unknownKeys,
  //     catchall: merging._def.catchall,
  //     shape: () =>
  //       objectUtil.mergeShapes(this._def.shape(), merging._def.shape()),
  //     typeName: ZodFirstPartyTypeKind.ZodObject,
  //   }) as any;
  //   return merged;
  // }
  setKey(key, schema) {
    return this.augment({ [key]: schema });
  }
  // merge<Incoming extends AnyZodObject>(
  //   merging: Incoming
  // ): //ZodObject<T & Incoming["_shape"], UnknownKeys, Catchall> = (merging) => {
  // ZodObject<
  //   extendShape<T, ReturnType<Incoming["_def"]["shape"]>>,
  //   Incoming["_def"]["unknownKeys"],
  //   Incoming["_def"]["catchall"]
  // > {
  //   // const mergedShape = objectUtil.mergeShapes(
  //   //   this._def.shape(),
  //   //   merging._def.shape()
  //   // );
  //   const merged: any = new ZodObject({
  //     unknownKeys: merging._def.unknownKeys,
  //     catchall: merging._def.catchall,
  //     shape: () =>
  //       objectUtil.mergeShapes(this._def.shape(), merging._def.shape()),
  //     typeName: ZodFirstPartyTypeKind.ZodObject,
  //   }) as any;
  //   return merged;
  // }
  catchall(index) {
    return new _ZodObject({
      ...this._def,
      catchall: index
    });
  }
  pick(mask) {
    const shape = {};
    for (const key of util.objectKeys(mask)) {
      if (mask[key] && this.shape[key]) {
        shape[key] = this.shape[key];
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => shape
    });
  }
  omit(mask) {
    const shape = {};
    for (const key of util.objectKeys(this.shape)) {
      if (!mask[key]) {
        shape[key] = this.shape[key];
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => shape
    });
  }
  /**
   * @deprecated
   */
  deepPartial() {
    return deepPartialify(this);
  }
  partial(mask) {
    const newShape = {};
    for (const key of util.objectKeys(this.shape)) {
      const fieldSchema = this.shape[key];
      if (mask && !mask[key]) {
        newShape[key] = fieldSchema;
      } else {
        newShape[key] = fieldSchema.optional();
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => newShape
    });
  }
  required(mask) {
    const newShape = {};
    for (const key of util.objectKeys(this.shape)) {
      if (mask && !mask[key]) {
        newShape[key] = this.shape[key];
      } else {
        const fieldSchema = this.shape[key];
        let newField = fieldSchema;
        while (newField instanceof ZodOptional) {
          newField = newField._def.innerType;
        }
        newShape[key] = newField;
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => newShape
    });
  }
  keyof() {
    return createZodEnum(util.objectKeys(this.shape));
  }
};
ZodObject.create = (shape, params) => {
  return new ZodObject({
    shape: () => shape,
    unknownKeys: "strip",
    catchall: ZodNever.create(),
    typeName: ZodFirstPartyTypeKind.ZodObject,
    ...processCreateParams(params)
  });
};
ZodObject.strictCreate = (shape, params) => {
  return new ZodObject({
    shape: () => shape,
    unknownKeys: "strict",
    catchall: ZodNever.create(),
    typeName: ZodFirstPartyTypeKind.ZodObject,
    ...processCreateParams(params)
  });
};
ZodObject.lazycreate = (shape, params) => {
  return new ZodObject({
    shape,
    unknownKeys: "strip",
    catchall: ZodNever.create(),
    typeName: ZodFirstPartyTypeKind.ZodObject,
    ...processCreateParams(params)
  });
};
var ZodUnion = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const options = this._def.options;
    function handleResults(results) {
      for (const result of results) {
        if (result.result.status === "valid") {
          return result.result;
        }
      }
      for (const result of results) {
        if (result.result.status === "dirty") {
          ctx.common.issues.push(...result.ctx.common.issues);
          return result.result;
        }
      }
      const unionErrors = results.map((result) => new ZodError(result.ctx.common.issues));
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_union,
        unionErrors
      });
      return INVALID;
    }
    if (ctx.common.async) {
      return Promise.all(options.map(async (option) => {
        const childCtx = {
          ...ctx,
          common: {
            ...ctx.common,
            issues: []
          },
          parent: null
        };
        return {
          result: await option._parseAsync({
            data: ctx.data,
            path: ctx.path,
            parent: childCtx
          }),
          ctx: childCtx
        };
      })).then(handleResults);
    } else {
      let dirty = void 0;
      const issues = [];
      for (const option of options) {
        const childCtx = {
          ...ctx,
          common: {
            ...ctx.common,
            issues: []
          },
          parent: null
        };
        const result = option._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: childCtx
        });
        if (result.status === "valid") {
          return result;
        } else if (result.status === "dirty" && !dirty) {
          dirty = { result, ctx: childCtx };
        }
        if (childCtx.common.issues.length) {
          issues.push(childCtx.common.issues);
        }
      }
      if (dirty) {
        ctx.common.issues.push(...dirty.ctx.common.issues);
        return dirty.result;
      }
      const unionErrors = issues.map((issues2) => new ZodError(issues2));
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_union,
        unionErrors
      });
      return INVALID;
    }
  }
  get options() {
    return this._def.options;
  }
};
ZodUnion.create = (types, params) => {
  return new ZodUnion({
    options: types,
    typeName: ZodFirstPartyTypeKind.ZodUnion,
    ...processCreateParams(params)
  });
};
var getDiscriminator = (type) => {
  if (type instanceof ZodLazy) {
    return getDiscriminator(type.schema);
  } else if (type instanceof ZodEffects) {
    return getDiscriminator(type.innerType());
  } else if (type instanceof ZodLiteral) {
    return [type.value];
  } else if (type instanceof ZodEnum) {
    return type.options;
  } else if (type instanceof ZodNativeEnum) {
    return util.objectValues(type.enum);
  } else if (type instanceof ZodDefault) {
    return getDiscriminator(type._def.innerType);
  } else if (type instanceof ZodUndefined) {
    return [void 0];
  } else if (type instanceof ZodNull) {
    return [null];
  } else if (type instanceof ZodOptional) {
    return [void 0, ...getDiscriminator(type.unwrap())];
  } else if (type instanceof ZodNullable) {
    return [null, ...getDiscriminator(type.unwrap())];
  } else if (type instanceof ZodBranded) {
    return getDiscriminator(type.unwrap());
  } else if (type instanceof ZodReadonly) {
    return getDiscriminator(type.unwrap());
  } else if (type instanceof ZodCatch) {
    return getDiscriminator(type._def.innerType);
  } else {
    return [];
  }
};
var ZodDiscriminatedUnion = class _ZodDiscriminatedUnion extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.object) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.object,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const discriminator = this.discriminator;
    const discriminatorValue = ctx.data[discriminator];
    const option = this.optionsMap.get(discriminatorValue);
    if (!option) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_union_discriminator,
        options: Array.from(this.optionsMap.keys()),
        path: [discriminator]
      });
      return INVALID;
    }
    if (ctx.common.async) {
      return option._parseAsync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      });
    } else {
      return option._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      });
    }
  }
  get discriminator() {
    return this._def.discriminator;
  }
  get options() {
    return this._def.options;
  }
  get optionsMap() {
    return this._def.optionsMap;
  }
  /**
   * The constructor of the discriminated union schema. Its behaviour is very similar to that of the normal z.union() constructor.
   * However, it only allows a union of objects, all of which need to share a discriminator property. This property must
   * have a different value for each object in the union.
   * @param discriminator the name of the discriminator property
   * @param types an array of object schemas
   * @param params
   */
  static create(discriminator, options, params) {
    const optionsMap = /* @__PURE__ */ new Map();
    for (const type of options) {
      const discriminatorValues = getDiscriminator(type.shape[discriminator]);
      if (!discriminatorValues.length) {
        throw new Error(`A discriminator value for key \`${discriminator}\` could not be extracted from all schema options`);
      }
      for (const value of discriminatorValues) {
        if (optionsMap.has(value)) {
          throw new Error(`Discriminator property ${String(discriminator)} has duplicate value ${String(value)}`);
        }
        optionsMap.set(value, type);
      }
    }
    return new _ZodDiscriminatedUnion({
      typeName: ZodFirstPartyTypeKind.ZodDiscriminatedUnion,
      discriminator,
      options,
      optionsMap,
      ...processCreateParams(params)
    });
  }
};
function mergeValues(a, b) {
  const aType = getParsedType(a);
  const bType = getParsedType(b);
  if (a === b) {
    return { valid: true, data: a };
  } else if (aType === ZodParsedType.object && bType === ZodParsedType.object) {
    const bKeys = util.objectKeys(b);
    const sharedKeys = util.objectKeys(a).filter((key) => bKeys.indexOf(key) !== -1);
    const newObj = { ...a, ...b };
    for (const key of sharedKeys) {
      const sharedValue = mergeValues(a[key], b[key]);
      if (!sharedValue.valid) {
        return { valid: false };
      }
      newObj[key] = sharedValue.data;
    }
    return { valid: true, data: newObj };
  } else if (aType === ZodParsedType.array && bType === ZodParsedType.array) {
    if (a.length !== b.length) {
      return { valid: false };
    }
    const newArray = [];
    for (let index = 0; index < a.length; index++) {
      const itemA = a[index];
      const itemB = b[index];
      const sharedValue = mergeValues(itemA, itemB);
      if (!sharedValue.valid) {
        return { valid: false };
      }
      newArray.push(sharedValue.data);
    }
    return { valid: true, data: newArray };
  } else if (aType === ZodParsedType.date && bType === ZodParsedType.date && +a === +b) {
    return { valid: true, data: a };
  } else {
    return { valid: false };
  }
}
var ZodIntersection = class extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    const handleParsed = (parsedLeft, parsedRight) => {
      if (isAborted(parsedLeft) || isAborted(parsedRight)) {
        return INVALID;
      }
      const merged = mergeValues(parsedLeft.value, parsedRight.value);
      if (!merged.valid) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_intersection_types
        });
        return INVALID;
      }
      if (isDirty(parsedLeft) || isDirty(parsedRight)) {
        status.dirty();
      }
      return { status: status.value, value: merged.data };
    };
    if (ctx.common.async) {
      return Promise.all([
        this._def.left._parseAsync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        }),
        this._def.right._parseAsync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        })
      ]).then(([left, right]) => handleParsed(left, right));
    } else {
      return handleParsed(this._def.left._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      }), this._def.right._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      }));
    }
  }
};
ZodIntersection.create = (left, right, params) => {
  return new ZodIntersection({
    left,
    right,
    typeName: ZodFirstPartyTypeKind.ZodIntersection,
    ...processCreateParams(params)
  });
};
var ZodTuple = class _ZodTuple extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.array) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.array,
        received: ctx.parsedType
      });
      return INVALID;
    }
    if (ctx.data.length < this._def.items.length) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.too_small,
        minimum: this._def.items.length,
        inclusive: true,
        exact: false,
        type: "array"
      });
      return INVALID;
    }
    const rest = this._def.rest;
    if (!rest && ctx.data.length > this._def.items.length) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.too_big,
        maximum: this._def.items.length,
        inclusive: true,
        exact: false,
        type: "array"
      });
      status.dirty();
    }
    const items = [...ctx.data].map((item, itemIndex) => {
      const schema = this._def.items[itemIndex] || this._def.rest;
      if (!schema)
        return null;
      return schema._parse(new ParseInputLazyPath(ctx, item, ctx.path, itemIndex));
    }).filter((x) => !!x);
    if (ctx.common.async) {
      return Promise.all(items).then((results) => {
        return ParseStatus.mergeArray(status, results);
      });
    } else {
      return ParseStatus.mergeArray(status, items);
    }
  }
  get items() {
    return this._def.items;
  }
  rest(rest) {
    return new _ZodTuple({
      ...this._def,
      rest
    });
  }
};
ZodTuple.create = (schemas, params) => {
  if (!Array.isArray(schemas)) {
    throw new Error("You must pass an array of schemas to z.tuple([ ... ])");
  }
  return new ZodTuple({
    items: schemas,
    typeName: ZodFirstPartyTypeKind.ZodTuple,
    rest: null,
    ...processCreateParams(params)
  });
};
var ZodRecord = class _ZodRecord extends ZodType {
  get keySchema() {
    return this._def.keyType;
  }
  get valueSchema() {
    return this._def.valueType;
  }
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.object) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.object,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const pairs = [];
    const keyType = this._def.keyType;
    const valueType = this._def.valueType;
    for (const key in ctx.data) {
      pairs.push({
        key: keyType._parse(new ParseInputLazyPath(ctx, key, ctx.path, key)),
        value: valueType._parse(new ParseInputLazyPath(ctx, ctx.data[key], ctx.path, key)),
        alwaysSet: key in ctx.data
      });
    }
    if (ctx.common.async) {
      return ParseStatus.mergeObjectAsync(status, pairs);
    } else {
      return ParseStatus.mergeObjectSync(status, pairs);
    }
  }
  get element() {
    return this._def.valueType;
  }
  static create(first, second, third) {
    if (second instanceof ZodType) {
      return new _ZodRecord({
        keyType: first,
        valueType: second,
        typeName: ZodFirstPartyTypeKind.ZodRecord,
        ...processCreateParams(third)
      });
    }
    return new _ZodRecord({
      keyType: ZodString.create(),
      valueType: first,
      typeName: ZodFirstPartyTypeKind.ZodRecord,
      ...processCreateParams(second)
    });
  }
};
var ZodMap = class extends ZodType {
  get keySchema() {
    return this._def.keyType;
  }
  get valueSchema() {
    return this._def.valueType;
  }
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.map) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.map,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const keyType = this._def.keyType;
    const valueType = this._def.valueType;
    const pairs = [...ctx.data.entries()].map(([key, value], index) => {
      return {
        key: keyType._parse(new ParseInputLazyPath(ctx, key, ctx.path, [index, "key"])),
        value: valueType._parse(new ParseInputLazyPath(ctx, value, ctx.path, [index, "value"]))
      };
    });
    if (ctx.common.async) {
      const finalMap = /* @__PURE__ */ new Map();
      return Promise.resolve().then(async () => {
        for (const pair of pairs) {
          const key = await pair.key;
          const value = await pair.value;
          if (key.status === "aborted" || value.status === "aborted") {
            return INVALID;
          }
          if (key.status === "dirty" || value.status === "dirty") {
            status.dirty();
          }
          finalMap.set(key.value, value.value);
        }
        return { status: status.value, value: finalMap };
      });
    } else {
      const finalMap = /* @__PURE__ */ new Map();
      for (const pair of pairs) {
        const key = pair.key;
        const value = pair.value;
        if (key.status === "aborted" || value.status === "aborted") {
          return INVALID;
        }
        if (key.status === "dirty" || value.status === "dirty") {
          status.dirty();
        }
        finalMap.set(key.value, value.value);
      }
      return { status: status.value, value: finalMap };
    }
  }
};
ZodMap.create = (keyType, valueType, params) => {
  return new ZodMap({
    valueType,
    keyType,
    typeName: ZodFirstPartyTypeKind.ZodMap,
    ...processCreateParams(params)
  });
};
var ZodSet = class _ZodSet extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.set) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.set,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const def = this._def;
    if (def.minSize !== null) {
      if (ctx.data.size < def.minSize.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_small,
          minimum: def.minSize.value,
          type: "set",
          inclusive: true,
          exact: false,
          message: def.minSize.message
        });
        status.dirty();
      }
    }
    if (def.maxSize !== null) {
      if (ctx.data.size > def.maxSize.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_big,
          maximum: def.maxSize.value,
          type: "set",
          inclusive: true,
          exact: false,
          message: def.maxSize.message
        });
        status.dirty();
      }
    }
    const valueType = this._def.valueType;
    function finalizeSet(elements2) {
      const parsedSet = /* @__PURE__ */ new Set();
      for (const element of elements2) {
        if (element.status === "aborted")
          return INVALID;
        if (element.status === "dirty")
          status.dirty();
        parsedSet.add(element.value);
      }
      return { status: status.value, value: parsedSet };
    }
    const elements = [...ctx.data.values()].map((item, i) => valueType._parse(new ParseInputLazyPath(ctx, item, ctx.path, i)));
    if (ctx.common.async) {
      return Promise.all(elements).then((elements2) => finalizeSet(elements2));
    } else {
      return finalizeSet(elements);
    }
  }
  min(minSize, message) {
    return new _ZodSet({
      ...this._def,
      minSize: { value: minSize, message: errorUtil.toString(message) }
    });
  }
  max(maxSize, message) {
    return new _ZodSet({
      ...this._def,
      maxSize: { value: maxSize, message: errorUtil.toString(message) }
    });
  }
  size(size, message) {
    return this.min(size, message).max(size, message);
  }
  nonempty(message) {
    return this.min(1, message);
  }
};
ZodSet.create = (valueType, params) => {
  return new ZodSet({
    valueType,
    minSize: null,
    maxSize: null,
    typeName: ZodFirstPartyTypeKind.ZodSet,
    ...processCreateParams(params)
  });
};
var ZodFunction = class _ZodFunction extends ZodType {
  constructor() {
    super(...arguments);
    this.validate = this.implement;
  }
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.function) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.function,
        received: ctx.parsedType
      });
      return INVALID;
    }
    function makeArgsIssue(args, error) {
      return makeIssue({
        data: args,
        path: ctx.path,
        errorMaps: [ctx.common.contextualErrorMap, ctx.schemaErrorMap, getErrorMap(), en_default].filter((x) => !!x),
        issueData: {
          code: ZodIssueCode.invalid_arguments,
          argumentsError: error
        }
      });
    }
    function makeReturnsIssue(returns, error) {
      return makeIssue({
        data: returns,
        path: ctx.path,
        errorMaps: [ctx.common.contextualErrorMap, ctx.schemaErrorMap, getErrorMap(), en_default].filter((x) => !!x),
        issueData: {
          code: ZodIssueCode.invalid_return_type,
          returnTypeError: error
        }
      });
    }
    const params = { errorMap: ctx.common.contextualErrorMap };
    const fn = ctx.data;
    if (this._def.returns instanceof ZodPromise) {
      const me = this;
      return OK(async function(...args) {
        const error = new ZodError([]);
        const parsedArgs = await me._def.args.parseAsync(args, params).catch((e) => {
          error.addIssue(makeArgsIssue(args, e));
          throw error;
        });
        const result = await Reflect.apply(fn, this, parsedArgs);
        const parsedReturns = await me._def.returns._def.type.parseAsync(result, params).catch((e) => {
          error.addIssue(makeReturnsIssue(result, e));
          throw error;
        });
        return parsedReturns;
      });
    } else {
      const me = this;
      return OK(function(...args) {
        const parsedArgs = me._def.args.safeParse(args, params);
        if (!parsedArgs.success) {
          throw new ZodError([makeArgsIssue(args, parsedArgs.error)]);
        }
        const result = Reflect.apply(fn, this, parsedArgs.data);
        const parsedReturns = me._def.returns.safeParse(result, params);
        if (!parsedReturns.success) {
          throw new ZodError([makeReturnsIssue(result, parsedReturns.error)]);
        }
        return parsedReturns.data;
      });
    }
  }
  parameters() {
    return this._def.args;
  }
  returnType() {
    return this._def.returns;
  }
  args(...items) {
    return new _ZodFunction({
      ...this._def,
      args: ZodTuple.create(items).rest(ZodUnknown.create())
    });
  }
  returns(returnType) {
    return new _ZodFunction({
      ...this._def,
      returns: returnType
    });
  }
  implement(func) {
    const validatedFunc = this.parse(func);
    return validatedFunc;
  }
  strictImplement(func) {
    const validatedFunc = this.parse(func);
    return validatedFunc;
  }
  static create(args, returns, params) {
    return new _ZodFunction({
      args: args ? args : ZodTuple.create([]).rest(ZodUnknown.create()),
      returns: returns || ZodUnknown.create(),
      typeName: ZodFirstPartyTypeKind.ZodFunction,
      ...processCreateParams(params)
    });
  }
};
var ZodLazy = class extends ZodType {
  get schema() {
    return this._def.getter();
  }
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const lazySchema = this._def.getter();
    return lazySchema._parse({ data: ctx.data, path: ctx.path, parent: ctx });
  }
};
ZodLazy.create = (getter, params) => {
  return new ZodLazy({
    getter,
    typeName: ZodFirstPartyTypeKind.ZodLazy,
    ...processCreateParams(params)
  });
};
var ZodLiteral = class extends ZodType {
  _parse(input) {
    if (input.data !== this._def.value) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        received: ctx.data,
        code: ZodIssueCode.invalid_literal,
        expected: this._def.value
      });
      return INVALID;
    }
    return { status: "valid", value: input.data };
  }
  get value() {
    return this._def.value;
  }
};
ZodLiteral.create = (value, params) => {
  return new ZodLiteral({
    value,
    typeName: ZodFirstPartyTypeKind.ZodLiteral,
    ...processCreateParams(params)
  });
};
function createZodEnum(values, params) {
  return new ZodEnum({
    values,
    typeName: ZodFirstPartyTypeKind.ZodEnum,
    ...processCreateParams(params)
  });
}
var ZodEnum = class _ZodEnum extends ZodType {
  _parse(input) {
    if (typeof input.data !== "string") {
      const ctx = this._getOrReturnCtx(input);
      const expectedValues = this._def.values;
      addIssueToContext(ctx, {
        expected: util.joinValues(expectedValues),
        received: ctx.parsedType,
        code: ZodIssueCode.invalid_type
      });
      return INVALID;
    }
    if (!this._cache) {
      this._cache = new Set(this._def.values);
    }
    if (!this._cache.has(input.data)) {
      const ctx = this._getOrReturnCtx(input);
      const expectedValues = this._def.values;
      addIssueToContext(ctx, {
        received: ctx.data,
        code: ZodIssueCode.invalid_enum_value,
        options: expectedValues
      });
      return INVALID;
    }
    return OK(input.data);
  }
  get options() {
    return this._def.values;
  }
  get enum() {
    const enumValues = {};
    for (const val of this._def.values) {
      enumValues[val] = val;
    }
    return enumValues;
  }
  get Values() {
    const enumValues = {};
    for (const val of this._def.values) {
      enumValues[val] = val;
    }
    return enumValues;
  }
  get Enum() {
    const enumValues = {};
    for (const val of this._def.values) {
      enumValues[val] = val;
    }
    return enumValues;
  }
  extract(values, newDef = this._def) {
    return _ZodEnum.create(values, {
      ...this._def,
      ...newDef
    });
  }
  exclude(values, newDef = this._def) {
    return _ZodEnum.create(this.options.filter((opt) => !values.includes(opt)), {
      ...this._def,
      ...newDef
    });
  }
};
ZodEnum.create = createZodEnum;
var ZodNativeEnum = class extends ZodType {
  _parse(input) {
    const nativeEnumValues = util.getValidEnumValues(this._def.values);
    const ctx = this._getOrReturnCtx(input);
    if (ctx.parsedType !== ZodParsedType.string && ctx.parsedType !== ZodParsedType.number) {
      const expectedValues = util.objectValues(nativeEnumValues);
      addIssueToContext(ctx, {
        expected: util.joinValues(expectedValues),
        received: ctx.parsedType,
        code: ZodIssueCode.invalid_type
      });
      return INVALID;
    }
    if (!this._cache) {
      this._cache = new Set(util.getValidEnumValues(this._def.values));
    }
    if (!this._cache.has(input.data)) {
      const expectedValues = util.objectValues(nativeEnumValues);
      addIssueToContext(ctx, {
        received: ctx.data,
        code: ZodIssueCode.invalid_enum_value,
        options: expectedValues
      });
      return INVALID;
    }
    return OK(input.data);
  }
  get enum() {
    return this._def.values;
  }
};
ZodNativeEnum.create = (values, params) => {
  return new ZodNativeEnum({
    values,
    typeName: ZodFirstPartyTypeKind.ZodNativeEnum,
    ...processCreateParams(params)
  });
};
var ZodPromise = class extends ZodType {
  unwrap() {
    return this._def.type;
  }
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.promise && ctx.common.async === false) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.promise,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const promisified = ctx.parsedType === ZodParsedType.promise ? ctx.data : Promise.resolve(ctx.data);
    return OK(promisified.then((data) => {
      return this._def.type.parseAsync(data, {
        path: ctx.path,
        errorMap: ctx.common.contextualErrorMap
      });
    }));
  }
};
ZodPromise.create = (schema, params) => {
  return new ZodPromise({
    type: schema,
    typeName: ZodFirstPartyTypeKind.ZodPromise,
    ...processCreateParams(params)
  });
};
var ZodEffects = class extends ZodType {
  innerType() {
    return this._def.schema;
  }
  sourceType() {
    return this._def.schema._def.typeName === ZodFirstPartyTypeKind.ZodEffects ? this._def.schema.sourceType() : this._def.schema;
  }
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    const effect = this._def.effect || null;
    const checkCtx = {
      addIssue: (arg) => {
        addIssueToContext(ctx, arg);
        if (arg.fatal) {
          status.abort();
        } else {
          status.dirty();
        }
      },
      get path() {
        return ctx.path;
      }
    };
    checkCtx.addIssue = checkCtx.addIssue.bind(checkCtx);
    if (effect.type === "preprocess") {
      const processed = effect.transform(ctx.data, checkCtx);
      if (ctx.common.async) {
        return Promise.resolve(processed).then(async (processed2) => {
          if (status.value === "aborted")
            return INVALID;
          const result = await this._def.schema._parseAsync({
            data: processed2,
            path: ctx.path,
            parent: ctx
          });
          if (result.status === "aborted")
            return INVALID;
          if (result.status === "dirty")
            return DIRTY(result.value);
          if (status.value === "dirty")
            return DIRTY(result.value);
          return result;
        });
      } else {
        if (status.value === "aborted")
          return INVALID;
        const result = this._def.schema._parseSync({
          data: processed,
          path: ctx.path,
          parent: ctx
        });
        if (result.status === "aborted")
          return INVALID;
        if (result.status === "dirty")
          return DIRTY(result.value);
        if (status.value === "dirty")
          return DIRTY(result.value);
        return result;
      }
    }
    if (effect.type === "refinement") {
      const executeRefinement = (acc) => {
        const result = effect.refinement(acc, checkCtx);
        if (ctx.common.async) {
          return Promise.resolve(result);
        }
        if (result instanceof Promise) {
          throw new Error("Async refinement encountered during synchronous parse operation. Use .parseAsync instead.");
        }
        return acc;
      };
      if (ctx.common.async === false) {
        const inner = this._def.schema._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
        if (inner.status === "aborted")
          return INVALID;
        if (inner.status === "dirty")
          status.dirty();
        executeRefinement(inner.value);
        return { status: status.value, value: inner.value };
      } else {
        return this._def.schema._parseAsync({ data: ctx.data, path: ctx.path, parent: ctx }).then((inner) => {
          if (inner.status === "aborted")
            return INVALID;
          if (inner.status === "dirty")
            status.dirty();
          return executeRefinement(inner.value).then(() => {
            return { status: status.value, value: inner.value };
          });
        });
      }
    }
    if (effect.type === "transform") {
      if (ctx.common.async === false) {
        const base = this._def.schema._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
        if (!isValid(base))
          return INVALID;
        const result = effect.transform(base.value, checkCtx);
        if (result instanceof Promise) {
          throw new Error(`Asynchronous transform encountered during synchronous parse operation. Use .parseAsync instead.`);
        }
        return { status: status.value, value: result };
      } else {
        return this._def.schema._parseAsync({ data: ctx.data, path: ctx.path, parent: ctx }).then((base) => {
          if (!isValid(base))
            return INVALID;
          return Promise.resolve(effect.transform(base.value, checkCtx)).then((result) => ({
            status: status.value,
            value: result
          }));
        });
      }
    }
    util.assertNever(effect);
  }
};
ZodEffects.create = (schema, effect, params) => {
  return new ZodEffects({
    schema,
    typeName: ZodFirstPartyTypeKind.ZodEffects,
    effect,
    ...processCreateParams(params)
  });
};
ZodEffects.createWithPreprocess = (preprocess, schema, params) => {
  return new ZodEffects({
    schema,
    effect: { type: "preprocess", transform: preprocess },
    typeName: ZodFirstPartyTypeKind.ZodEffects,
    ...processCreateParams(params)
  });
};
var ZodOptional = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType === ZodParsedType.undefined) {
      return OK(void 0);
    }
    return this._def.innerType._parse(input);
  }
  unwrap() {
    return this._def.innerType;
  }
};
ZodOptional.create = (type, params) => {
  return new ZodOptional({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodOptional,
    ...processCreateParams(params)
  });
};
var ZodNullable = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType === ZodParsedType.null) {
      return OK(null);
    }
    return this._def.innerType._parse(input);
  }
  unwrap() {
    return this._def.innerType;
  }
};
ZodNullable.create = (type, params) => {
  return new ZodNullable({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodNullable,
    ...processCreateParams(params)
  });
};
var ZodDefault = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    let data = ctx.data;
    if (ctx.parsedType === ZodParsedType.undefined) {
      data = this._def.defaultValue();
    }
    return this._def.innerType._parse({
      data,
      path: ctx.path,
      parent: ctx
    });
  }
  removeDefault() {
    return this._def.innerType;
  }
};
ZodDefault.create = (type, params) => {
  return new ZodDefault({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodDefault,
    defaultValue: typeof params.default === "function" ? params.default : () => params.default,
    ...processCreateParams(params)
  });
};
var ZodCatch = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const newCtx = {
      ...ctx,
      common: {
        ...ctx.common,
        issues: []
      }
    };
    const result = this._def.innerType._parse({
      data: newCtx.data,
      path: newCtx.path,
      parent: {
        ...newCtx
      }
    });
    if (isAsync(result)) {
      return result.then((result2) => {
        return {
          status: "valid",
          value: result2.status === "valid" ? result2.value : this._def.catchValue({
            get error() {
              return new ZodError(newCtx.common.issues);
            },
            input: newCtx.data
          })
        };
      });
    } else {
      return {
        status: "valid",
        value: result.status === "valid" ? result.value : this._def.catchValue({
          get error() {
            return new ZodError(newCtx.common.issues);
          },
          input: newCtx.data
        })
      };
    }
  }
  removeCatch() {
    return this._def.innerType;
  }
};
ZodCatch.create = (type, params) => {
  return new ZodCatch({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodCatch,
    catchValue: typeof params.catch === "function" ? params.catch : () => params.catch,
    ...processCreateParams(params)
  });
};
var ZodNaN = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.nan) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.nan,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return { status: "valid", value: input.data };
  }
};
ZodNaN.create = (params) => {
  return new ZodNaN({
    typeName: ZodFirstPartyTypeKind.ZodNaN,
    ...processCreateParams(params)
  });
};
var BRAND = Symbol("zod_brand");
var ZodBranded = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const data = ctx.data;
    return this._def.type._parse({
      data,
      path: ctx.path,
      parent: ctx
    });
  }
  unwrap() {
    return this._def.type;
  }
};
var ZodPipeline = class _ZodPipeline extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.common.async) {
      const handleAsync = async () => {
        const inResult = await this._def.in._parseAsync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
        if (inResult.status === "aborted")
          return INVALID;
        if (inResult.status === "dirty") {
          status.dirty();
          return DIRTY(inResult.value);
        } else {
          return this._def.out._parseAsync({
            data: inResult.value,
            path: ctx.path,
            parent: ctx
          });
        }
      };
      return handleAsync();
    } else {
      const inResult = this._def.in._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      });
      if (inResult.status === "aborted")
        return INVALID;
      if (inResult.status === "dirty") {
        status.dirty();
        return {
          status: "dirty",
          value: inResult.value
        };
      } else {
        return this._def.out._parseSync({
          data: inResult.value,
          path: ctx.path,
          parent: ctx
        });
      }
    }
  }
  static create(a, b) {
    return new _ZodPipeline({
      in: a,
      out: b,
      typeName: ZodFirstPartyTypeKind.ZodPipeline
    });
  }
};
var ZodReadonly = class extends ZodType {
  _parse(input) {
    const result = this._def.innerType._parse(input);
    const freeze = (data) => {
      if (isValid(data)) {
        data.value = Object.freeze(data.value);
      }
      return data;
    };
    return isAsync(result) ? result.then((data) => freeze(data)) : freeze(result);
  }
  unwrap() {
    return this._def.innerType;
  }
};
ZodReadonly.create = (type, params) => {
  return new ZodReadonly({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodReadonly,
    ...processCreateParams(params)
  });
};
function cleanParams(params, data) {
  const p = typeof params === "function" ? params(data) : typeof params === "string" ? { message: params } : params;
  const p2 = typeof p === "string" ? { message: p } : p;
  return p2;
}
function custom(check, _params = {}, fatal) {
  if (check)
    return ZodAny.create().superRefine((data, ctx) => {
      const r = check(data);
      if (r instanceof Promise) {
        return r.then((r2) => {
          if (!r2) {
            const params = cleanParams(_params, data);
            const _fatal = params.fatal ?? fatal ?? true;
            ctx.addIssue({ code: "custom", ...params, fatal: _fatal });
          }
        });
      }
      if (!r) {
        const params = cleanParams(_params, data);
        const _fatal = params.fatal ?? fatal ?? true;
        ctx.addIssue({ code: "custom", ...params, fatal: _fatal });
      }
      return;
    });
  return ZodAny.create();
}
var late = {
  object: ZodObject.lazycreate
};
var ZodFirstPartyTypeKind;
(function(ZodFirstPartyTypeKind2) {
  ZodFirstPartyTypeKind2["ZodString"] = "ZodString";
  ZodFirstPartyTypeKind2["ZodNumber"] = "ZodNumber";
  ZodFirstPartyTypeKind2["ZodNaN"] = "ZodNaN";
  ZodFirstPartyTypeKind2["ZodBigInt"] = "ZodBigInt";
  ZodFirstPartyTypeKind2["ZodBoolean"] = "ZodBoolean";
  ZodFirstPartyTypeKind2["ZodDate"] = "ZodDate";
  ZodFirstPartyTypeKind2["ZodSymbol"] = "ZodSymbol";
  ZodFirstPartyTypeKind2["ZodUndefined"] = "ZodUndefined";
  ZodFirstPartyTypeKind2["ZodNull"] = "ZodNull";
  ZodFirstPartyTypeKind2["ZodAny"] = "ZodAny";
  ZodFirstPartyTypeKind2["ZodUnknown"] = "ZodUnknown";
  ZodFirstPartyTypeKind2["ZodNever"] = "ZodNever";
  ZodFirstPartyTypeKind2["ZodVoid"] = "ZodVoid";
  ZodFirstPartyTypeKind2["ZodArray"] = "ZodArray";
  ZodFirstPartyTypeKind2["ZodObject"] = "ZodObject";
  ZodFirstPartyTypeKind2["ZodUnion"] = "ZodUnion";
  ZodFirstPartyTypeKind2["ZodDiscriminatedUnion"] = "ZodDiscriminatedUnion";
  ZodFirstPartyTypeKind2["ZodIntersection"] = "ZodIntersection";
  ZodFirstPartyTypeKind2["ZodTuple"] = "ZodTuple";
  ZodFirstPartyTypeKind2["ZodRecord"] = "ZodRecord";
  ZodFirstPartyTypeKind2["ZodMap"] = "ZodMap";
  ZodFirstPartyTypeKind2["ZodSet"] = "ZodSet";
  ZodFirstPartyTypeKind2["ZodFunction"] = "ZodFunction";
  ZodFirstPartyTypeKind2["ZodLazy"] = "ZodLazy";
  ZodFirstPartyTypeKind2["ZodLiteral"] = "ZodLiteral";
  ZodFirstPartyTypeKind2["ZodEnum"] = "ZodEnum";
  ZodFirstPartyTypeKind2["ZodEffects"] = "ZodEffects";
  ZodFirstPartyTypeKind2["ZodNativeEnum"] = "ZodNativeEnum";
  ZodFirstPartyTypeKind2["ZodOptional"] = "ZodOptional";
  ZodFirstPartyTypeKind2["ZodNullable"] = "ZodNullable";
  ZodFirstPartyTypeKind2["ZodDefault"] = "ZodDefault";
  ZodFirstPartyTypeKind2["ZodCatch"] = "ZodCatch";
  ZodFirstPartyTypeKind2["ZodPromise"] = "ZodPromise";
  ZodFirstPartyTypeKind2["ZodBranded"] = "ZodBranded";
  ZodFirstPartyTypeKind2["ZodPipeline"] = "ZodPipeline";
  ZodFirstPartyTypeKind2["ZodReadonly"] = "ZodReadonly";
})(ZodFirstPartyTypeKind || (ZodFirstPartyTypeKind = {}));
var instanceOfType = (cls, params = {
  message: `Input not instance of ${cls.name}`
}) => custom((data) => data instanceof cls, params);
var stringType = ZodString.create;
var numberType = ZodNumber.create;
var nanType = ZodNaN.create;
var bigIntType = ZodBigInt.create;
var booleanType = ZodBoolean.create;
var dateType = ZodDate.create;
var symbolType = ZodSymbol.create;
var undefinedType = ZodUndefined.create;
var nullType = ZodNull.create;
var anyType = ZodAny.create;
var unknownType = ZodUnknown.create;
var neverType = ZodNever.create;
var voidType = ZodVoid.create;
var arrayType = ZodArray.create;
var objectType = ZodObject.create;
var strictObjectType = ZodObject.strictCreate;
var unionType = ZodUnion.create;
var discriminatedUnionType = ZodDiscriminatedUnion.create;
var intersectionType = ZodIntersection.create;
var tupleType = ZodTuple.create;
var recordType = ZodRecord.create;
var mapType = ZodMap.create;
var setType = ZodSet.create;
var functionType = ZodFunction.create;
var lazyType = ZodLazy.create;
var literalType = ZodLiteral.create;
var enumType = ZodEnum.create;
var nativeEnumType = ZodNativeEnum.create;
var promiseType = ZodPromise.create;
var effectsType = ZodEffects.create;
var optionalType = ZodOptional.create;
var nullableType = ZodNullable.create;
var preprocessType = ZodEffects.createWithPreprocess;
var pipelineType = ZodPipeline.create;
var ostring = () => stringType().optional();
var onumber = () => numberType().optional();
var oboolean = () => booleanType().optional();
var coerce = {
  string: (arg) => ZodString.create({ ...arg, coerce: true }),
  number: (arg) => ZodNumber.create({ ...arg, coerce: true }),
  boolean: (arg) => ZodBoolean.create({
    ...arg,
    coerce: true
  }),
  bigint: (arg) => ZodBigInt.create({ ...arg, coerce: true }),
  date: (arg) => ZodDate.create({ ...arg, coerce: true })
};
var NEVER = INVALID;

// worker/env.ts
var CATEGORIES = [
  {
    key: "roads_potholes",
    label: "Roads and Potholes",
    impact: 10,
    departmentCategory: "roads_potholes",
    keywords: ["pothole", "road", "tar", "crack", "asphalt", "speed breaker", "gaddha", "sadak"]
  },
  {
    key: "garbage_waste",
    label: "Garbage and Waste",
    impact: 8,
    departmentCategory: "garbage_waste",
    keywords: ["garbage", "trash", "waste", "dump", "litter", "bin", "kachra", "sweeping"]
  },
  {
    key: "drainage_sewage",
    label: "Drainage and Sewage",
    impact: 12,
    departmentCategory: "drainage_sewage",
    keywords: ["drain", "sewage", "sewer", "nallah", "overflow", "manhole", "flood", "gutter"]
  },
  {
    key: "water_supply",
    label: "Water Supply",
    impact: 12,
    departmentCategory: "water_supply",
    keywords: ["water", "pipeline", "leak", "tap", "supply", "tank", "pani", "borewell"]
  },
  {
    key: "streetlights",
    label: "Streetlights",
    impact: 8,
    departmentCategory: "streetlights",
    keywords: ["streetlight", "street light", "lamp", "light", "pole", "dark", "bulb"]
  },
  {
    key: "pollution",
    label: "Pollution",
    impact: 9,
    departmentCategory: "pollution",
    keywords: ["pollution", "smoke", "dust", "burning", "noise", "air", "industrial"]
  },
  {
    key: "public_infrastructure",
    label: "Public Infrastructure",
    impact: 7,
    departmentCategory: "roads_potholes",
    keywords: ["footpath", "pavement", "bridge", "park", "bench", "playground", "railing", "signage"]
  },
  {
    key: "other",
    label: "Other Civic Issues",
    impact: 5,
    departmentCategory: "other",
    keywords: []
  }
];
var CATEGORY_KEYS = CATEGORIES.map((c) => c.key);
var SEVERITIES = ["low", "medium", "high", "critical"];

// worker/schemas.ts
var registerSchema = external_exports.object({
  fullName: external_exports.string().trim().min(2).max(80),
  email: external_exports.string().trim().toLowerCase().email().max(160),
  phone: external_exports.string().trim().regex(/^[0-9+\-\s]{8,16}$/).optional().or(external_exports.literal("")),
  password: external_exports.string().min(8).max(128),
  cityId: external_exports.string().min(1).optional(),
  preferredLanguage: external_exports.string().min(2).max(5).optional()
});
var loginSchema = external_exports.object({
  email: external_exports.string().trim().toLowerCase().email().max(160),
  password: external_exports.string().min(1).max(128)
});
var reportSchema = external_exports.object({
  title: external_exports.string().trim().min(6).max(120),
  description: external_exports.string().trim().min(20).max(4e3),
  category: external_exports.enum(CATEGORY_KEYS),
  severity: external_exports.enum(SEVERITIES),
  address: external_exports.string().trim().max(240).optional().or(external_exports.literal("")),
  lat: external_exports.number().min(-90).max(90),
  lng: external_exports.number().min(-180).max(180),
  locationSource: external_exports.enum(["gps", "map", "manual"]).default("map"),
  accuracy: external_exports.number().min(0).max(1e5).optional(),
  isPublic: external_exports.boolean().default(true)
});
var commentSchema = external_exports.object({
  body: external_exports.string().trim().min(2).max(1e3)
});
var statusSchema = external_exports.object({
  status: external_exports.enum(["under_review", "assigned", "in_progress", "resolved", "reopened"]),
  note: external_exports.string().trim().max(1e3).optional().or(external_exports.literal(""))
});
var assignSchema = external_exports.object({
  departmentId: external_exports.string().min(1),
  officerId: external_exports.string().min(1).optional().nullable(),
  note: external_exports.string().trim().max(500).optional().or(external_exports.literal(""))
});
var suspiciousSchema = external_exports.object({
  isSuspicious: external_exports.boolean(),
  reason: external_exports.string().trim().max(500).optional().or(external_exports.literal(""))
});
var profileSchema = external_exports.object({
  fullName: external_exports.string().trim().min(2).max(80),
  phone: external_exports.string().trim().regex(/^[0-9+\-\s]{8,16}$/).optional().or(external_exports.literal("")),
  preferredLanguage: external_exports.string().min(2).max(5)
});
var passwordSchema = external_exports.object({
  currentPassword: external_exports.string().min(1).max(128),
  newPassword: external_exports.string().min(8).max(128)
});
var departmentSchema = external_exports.object({
  cityId: external_exports.string().min(1).optional(),
  name: external_exports.string().trim().min(3).max(80),
  category: external_exports.string().trim().min(2).max(40),
  headName: external_exports.string().trim().max(80).optional().or(external_exports.literal("")),
  contactEmail: external_exports.string().trim().email().max(160).optional().or(external_exports.literal(""))
});
var citySchema = external_exports.object({
  name: external_exports.string().trim().min(2).max(80),
  state: external_exports.string().trim().min(2).max(80),
  centerLat: external_exports.number().min(-90).max(90),
  centerLng: external_exports.number().min(-180).max(180)
});
var roleSchema = external_exports.object({
  role: external_exports.enum(["citizen", "officer", "admin", "super_admin"]).optional(),
  cityId: external_exports.string().nullable().optional(),
  departmentId: external_exports.string().nullable().optional(),
  isActive: external_exports.boolean().optional()
});
var aiReviewSchema = external_exports.object({
  state: external_exports.enum(["approved", "flagged", "pending"]),
  note: external_exports.string().trim().max(500).optional().or(external_exports.literal(""))
});
var mergeSchema = external_exports.object({
  canonicalReportId: external_exports.string().min(3),
  memberReportIds: external_exports.array(external_exports.string().min(3)).min(1).max(20),
  note: external_exports.string().trim().max(500).optional().or(external_exports.literal(""))
});
function formatZodError(error) {
  const first = error.issues[0];
  if (!first) return "Invalid input.";
  const field = first.path.join(".");
  return field ? `${field}: ${first.message}` : first.message;
}

// worker/routes/auth.ts
var auth = new Hono3();
function toSessionUser(row) {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    cityId: row.city_id,
    departmentId: row.department_id,
    preferredLanguage: row.preferred_language
  };
}
auth.post("/register", async (c) => {
  const ip = clientIp(c.req.raw);
  if (!await rateLimit(c.env, `register:${ip}`, 8, 3600)) {
    throw new HttpError(429, "Too many sign-up attempts. Please try again later.");
  }
  const parsed = registerSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const body = parsed.data;
  const passwordError = validatePassword(body.password);
  if (passwordError) throw new HttpError(400, passwordError);
  const existing = await c.env.DB.prepare(`SELECT id FROM users WHERE email = ?`).bind(body.email).first();
  if (existing) throw new HttpError(409, "An account with this email already exists.");
  const cityId = body.cityId ?? (await c.env.DB.prepare(`SELECT id FROM cities WHERE is_active = 1 ORDER BY name LIMIT 1`).first())?.id;
  if (!cityId) throw new HttpError(500, "No cities are configured yet. Please contact the platform administrator.");
  const cityRow = await c.env.DB.prepare(`SELECT id FROM cities WHERE id = ? AND is_active = 1`).bind(cityId).first();
  if (!cityRow) throw new HttpError(400, "Selected city is not available.");
  const salt = newSalt();
  const id = nid("usr");
  const now = nowIso();
  await c.env.DB.prepare(
    `INSERT INTO users (id, email, phone, full_name, password_hash, password_salt, role, city_id, department_id,
      preferred_language, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'citizen', ?, NULL, ?, 1, ?, ?)`
  ).bind(
    id,
    body.email,
    body.phone || null,
    body.fullName,
    await hashPassword(body.password, salt),
    salt,
    cityId,
    body.preferredLanguage ?? "en",
    now,
    now
  ).run();
  const user = {
    id,
    email: body.email,
    fullName: body.fullName,
    role: "citizen",
    cityId,
    departmentId: null,
    preferredLanguage: body.preferredLanguage ?? "en"
  };
  const token = await createSession(c.env, id, c.req.header("user-agent") ?? null);
  setSessionCookie(c, token);
  await recordLogin(c.env, user, ip);
  await audit(c.env, user, "auth.register", "user", id, { email: body.email }, ip);
  return c.json({
    user,
    profile: { phone: body.phone || null, cityName: null, departmentName: null }
  });
});
auth.post("/login", async (c) => {
  const ip = clientIp(c.req.raw);
  const parsed = loginSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const { email, password } = parsed.data;
  if (!await rateLimit(c.env, `login:${ip}:${email}`, 10, 600)) {
    throw new HttpError(429, "Too many sign-in attempts. Please wait 10 minutes and try again.");
  }
  const row = await c.env.DB.prepare(`SELECT * FROM users WHERE email = ?`).bind(email).first();
  if (!row) throw new HttpError(401, "Incorrect email or password.");
  if (row.is_active !== 1) throw new HttpError(403, "This account has been disabled.");
  if (!demoAccountsAllowed(c.env) && isDemoAccountEmail(row.email)) {
    throw new HttpError(403, "Demo accounts are disabled in this environment. Sign in with a real account.");
  }
  const candidate = await hashPassword(password, row.password_salt);
  if (candidate !== row.password_hash) throw new HttpError(401, "Incorrect email or password.");
  const user = toSessionUser(row);
  const token = await createSession(c.env, user.id, c.req.header("user-agent") ?? null);
  setSessionCookie(c, token);
  await recordLogin(c.env, user, ip);
  return c.json({ user });
});
auth.post("/logout", async (c) => {
  const user = c.get("user");
  await destroySession(c);
  if (user) await audit(c.env, user, "auth.logout", "user", user.id, {});
  return c.json({ ok: true });
});
auth.get("/me", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ user: null }, 200);
  const row = await c.env.DB.prepare(
    `SELECT u.phone, u.preferred_language, c.name AS city_name, d.name AS department_name,
            (SELECT COUNT(*) FROM notifications n WHERE n.user_id = u.id AND n.is_read = 0) AS unread,
            (SELECT COUNT(*) FROM reports r WHERE r.reporter_id = u.id) AS report_count,
            (SELECT COUNT(*) FROM reports r WHERE r.reporter_id = u.id AND r.status = 'resolved') AS resolved_count
       FROM users u
       LEFT JOIN cities c ON c.id = u.city_id
       LEFT JOIN departments d ON d.id = u.department_id
      WHERE u.id = ?`
  ).bind(user.id).first();
  return c.json({
    user,
    profile: {
      phone: row?.phone ?? null,
      cityName: row?.city_name ?? null,
      departmentName: row?.department_name ?? null,
      preferredLanguage: row?.preferred_language ?? user.preferredLanguage,
      unreadNotifications: Number(row?.unread ?? 0),
      reportCount: Number(row?.report_count ?? 0),
      resolvedCount: Number(row?.resolved_count ?? 0)
    }
  });
});
auth.patch("/profile", async (c) => {
  const user = currentUser(c);
  const parsed = profileSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const { fullName, phone, preferredLanguage } = parsed.data;
  await c.env.DB.prepare(
    `UPDATE users SET full_name = ?, phone = ?, preferred_language = ?, updated_at = ? WHERE id = ?`
  ).bind(fullName, phone || null, preferredLanguage, nowIso(), user.id).run();
  await audit(c.env, user, "profile.update", "user", user.id, { fullName, preferredLanguage }, clientIp(c.req.raw));
  return c.json({ ok: true, user: { ...user, fullName, preferredLanguage } });
});
auth.post("/password", async (c) => {
  const user = currentUser(c);
  const parsed = passwordSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const row = await c.env.DB.prepare(`SELECT password_hash, password_salt FROM users WHERE id = ?`).bind(user.id).first();
  if (!row) throw new HttpError(404, "Account not found.");
  const policyError = validatePassword(parsed.data.newPassword);
  if (policyError) throw new HttpError(400, policyError);
  const current = await hashPassword(parsed.data.currentPassword, row.password_salt);
  if (current !== row.password_hash) throw new HttpError(400, "Current password is incorrect.");
  const salt = newSalt();
  await c.env.DB.prepare(`UPDATE users SET password_hash = ?, password_salt = ?, updated_at = ? WHERE id = ?`).bind(await hashPassword(parsed.data.newPassword, salt), salt, nowIso(), user.id).run();
  await deleteOtherSessions(c, user.id);
  await audit(c.env, user, "auth.password_change", "user", user.id, {}, clientIp(c.req.raw));
  return c.json({ ok: true, signedOut: false, otherSessionsSignedOut: true });
});
var auth_default = auth;

// worker/routes/reports.ts
init_lib();

// worker/routes/shared.ts
init_lib();
var REPORT_SELECT = `
  SELECT r.*, c.name AS city_name, d.name AS department_name, u.full_name AS reporter_name,
         (SELECT COUNT(*) FROM votes v WHERE v.report_id = r.id) AS vote_count,
         (SELECT COUNT(*) FROM comments cm WHERE cm.report_id = r.id AND cm.is_hidden = 0) AS comment_count,
         (SELECT a.officer_id FROM assignments a WHERE a.report_id = r.id AND a.is_active = 1 LIMIT 1) AS officer_id,
         (SELECT u2.full_name FROM assignments a2 JOIN users u2 ON u2.id = a2.officer_id
            WHERE a2.report_id = r.id AND a2.is_active = 1 LIMIT 1) AS officer_name
    FROM reports r
    JOIN cities c ON c.id = r.city_id
    LEFT JOIN departments d ON d.id = r.department_id
    JOIN users u ON u.id = r.reporter_id`;
function mapReport(row, viewer) {
  return {
    id: row.id,
    ticketNo: row.ticket_no,
    title: row.title,
    description: row.description,
    category: row.category,
    severity: row.severity,
    status: row.status,
    priorityLabel: row.priority_label,
    priorityScore: row.priority_score,
    cityId: row.city_id,
    cityName: row.city_name,
    departmentId: row.department_id,
    departmentName: row.department_name,
    reporterId: row.reporter_id,
    reporterName: row.reporter_name,
    officerId: row.officer_id ?? null,
    officerName: row.officer_name ?? null,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    isPublic: Boolean(row.is_public),
    isSuspicious: Boolean(row.is_suspicious),
    suspiciousReason: row.suspicious_reason,
    mergedIntoId: row.merged_into_id,
    duplicateCount: row.duplicate_count,
    reopenedCount: row.reopened_count,
    resolvedAt: row.resolved_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    voteCount: Number(row.vote_count ?? 0),
    commentCount: Number(row.comment_count ?? 0),
    hasVoted: viewer ? Boolean(row.has_voted) : false,
    isMine: viewer ? viewer.id === row.reporter_id : false
  };
}
function isAuthority(user) {
  return Boolean(user && (user.role === "officer" || user.role === "admin" || user.role === "super_admin"));
}
async function loadReport(env, id, viewer) {
  const row = await env.DB.prepare(`${REPORT_SELECT} WHERE r.id = ?`).bind(id).first();
  if (!row) throw new HttpError(404, "Report not found.");
  if (viewer) {
    const vote = await env.DB.prepare(`SELECT 1 AS v FROM votes WHERE report_id = ? AND user_id = ?`).bind(id, viewer.id).first();
    row.has_voted = vote ? 1 : 0;
  }
  return row;
}
function assertCanView(row, viewer) {
  if (viewer && isAuthority(viewer)) {
    if (viewer.role === "super_admin" || !viewer.cityId || viewer.cityId === row.city_id) return;
    throw new HttpError(403, "This report belongs to another city.");
  }
  if (viewer && viewer.id === row.reporter_id) return;
  if (row.is_public === 1 && !row.merged_into_id) return;
  if (!viewer) throw new HttpError(401, "This report is private. Sign in to view it.");
  throw new HttpError(403, "This report is private.");
}
async function loadMedia(env, reportId) {
  const { results } = await env.DB.prepare(
    `SELECT id, kind, mime_type, size_bytes, caption, created_at FROM report_media WHERE report_id = ? ORDER BY created_at`
  ).bind(reportId).all();
  return results.map((m) => ({
    id: m.id,
    kind: m.kind,
    mimeType: m.mime_type,
    sizeBytes: m.size_bytes,
    caption: m.caption,
    createdAt: m.created_at,
    url: `/api/media/${m.id}`
  }));
}
async function loadEvidence(env, reportId) {
  const { results } = await env.DB.prepare(
    `SELECT e.id, e.mime_type, e.kind, e.note, e.created_at, u.full_name AS uploaded_by
       FROM resolution_evidence e JOIN users u ON u.id = e.uploaded_by
      WHERE e.report_id = ? ORDER BY e.created_at`
  ).bind(reportId).all();
  return results.map((e) => ({
    id: e.id,
    mimeType: e.mime_type,
    kind: e.kind,
    note: e.note,
    uploadedBy: e.uploaded_by,
    createdAt: e.created_at,
    url: `/api/media/evidence/${e.id}`
  }));
}
async function loadHistory(env, reportId) {
  const { results } = await env.DB.prepare(
    `SELECT h.id, h.from_status, h.to_status, h.note, h.created_at, h.actor_role, u.full_name AS actor_name
       FROM report_status_history h LEFT JOIN users u ON u.id = h.actor_id
      WHERE h.report_id = ? ORDER BY h.created_at ASC`
  ).bind(reportId).all();
  return results.map((h) => ({
    id: h.id,
    fromStatus: h.from_status,
    toStatus: h.to_status,
    note: h.note,
    actorName: h.actor_name ?? "CityCare",
    actorRole: h.actor_role,
    createdAt: h.created_at
  }));
}
async function loadComments(env, reportId, viewer) {
  const { results } = await env.DB.prepare(
    `SELECT cm.id, cm.body, cm.is_official, cm.created_at, cm.user_id, u.full_name AS author_name, u.role AS author_role
       FROM comments cm JOIN users u ON u.id = cm.user_id
      WHERE cm.report_id = ? AND cm.is_hidden = 0
      ORDER BY cm.created_at ASC`
  ).bind(reportId).all();
  return results.map((c) => ({
    id: c.id,
    body: c.body,
    isOfficial: Boolean(c.is_official),
    createdAt: c.created_at,
    authorName: c.author_name,
    authorRole: c.author_role,
    isMine: viewer ? viewer.id === c.user_id : false
  }));
}
async function loadAi(env, reportId) {
  const row = await env.DB.prepare(
    `SELECT a.*, d.name AS department_name, u.full_name AS reviewer_name
       FROM ai_analysis a
       LEFT JOIN departments d ON d.id = a.department_id
       LEFT JOIN users u ON u.id = a.reviewed_by
      WHERE a.report_id = ? ORDER BY a.created_at DESC LIMIT 1`
  ).bind(reportId).first();
  if (!row) return null;
  const groups = await env.DB.prepare(
    `SELECT g.id, g.mode, g.confidence, g.status, g.created_at, g.note,
            (SELECT COUNT(*) FROM duplicate_group_members m WHERE m.group_id = g.id) AS member_count
       FROM duplicate_groups g
      WHERE g.canonical_report_id = ? OR g.id IN (SELECT group_id FROM duplicate_group_members WHERE report_id = ?)
      ORDER BY g.created_at DESC`
  ).bind(reportId, reportId).all();
  const members = await env.DB.prepare(
    `SELECT m.group_id, m.report_id, m.similarity, r.ticket_no, r.title
       FROM duplicate_group_members m JOIN reports r ON r.id = m.report_id
      WHERE m.group_id IN (SELECT id FROM duplicate_groups WHERE canonical_report_id = ? OR id IN
        (SELECT group_id FROM duplicate_group_members WHERE report_id = ?))`
  ).bind(reportId, reportId).all();
  return {
    id: row.id,
    priorityScore: row.priority_score,
    priorityLabel: row.priority_label,
    factors: safeParse(row.factors, []),
    departmentId: row.department_id,
    departmentName: row.department_name,
    departmentConfidence: row.department_confidence,
    summary: row.summary,
    duplicateCandidates: safeParse(row.duplicate_candidates, []),
    transcript: row.transcript,
    analysisNote: row.analysis_note,
    reviewState: row.review_state,
    reviewedBy: row.reviewer_name,
    reviewedAt: row.reviewed_at,
    createdAt: row.created_at,
    duplicateGroups: groups.results.map((g) => ({
      id: g.id,
      mode: g.mode,
      confidence: g.confidence,
      status: g.status,
      note: g.note,
      createdAt: g.created_at,
      memberCount: g.member_count,
      members: members.results.filter((m) => m.group_id === g.id).map((m) => ({
        reportId: m.report_id,
        ticketNo: m.ticket_no,
        title: m.title,
        similarity: m.similarity
      }))
    }))
  };
}
function safeParse(value, fallback) {
  if (!value) return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}
async function addStatus(env, reportId, from, to, note, actor) {
  await env.DB.prepare(
    `INSERT INTO report_status_history (id, report_id, from_status, to_status, note, actor_id, actor_role, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(`sth_${crypto.randomUUID()}`, reportId, from, to, note, actor?.id ?? null, actor?.role ?? null, nowIso()).run();
}

// worker/ai.ts
init_lib();
var SEVERITY_POINTS = { low: 8, medium: 18, high: 30, critical: 42 };
function estimatePriority(input) {
  const meta = CATEGORIES.find((c) => c.key === input.category);
  const impact = meta?.impact ?? 5;
  const votes = Math.min(12, Math.round(input.votes * 1.5));
  const frequency = Math.min(18, input.nearbyReports30d * 3);
  const distanceKm = haversine(input.lat, input.lng, input.cityCenter.lat, input.cityCenter.lng) / 1e3;
  const centrality = Math.max(0, Math.round(8 - Math.min(8, distanceKm / 2.5)));
  const severity = SEVERITY_POINTS[input.severity] ?? 18;
  const raw2 = severity + impact + votes + frequency + centrality;
  const score = Math.max(1, Math.min(100, raw2));
  const label = score >= 80 ? "critical" : score >= 58 ? "high" : score >= 34 ? "medium" : "low";
  return {
    score,
    label,
    factors: [
      { label: "Reported severity", value: severity, detail: `${input.severity} severity` },
      { label: "Category impact", value: impact, detail: meta?.label ?? input.category },
      { label: "Citizen support", value: votes, detail: `${input.votes} upvote(s)` },
      {
        label: "Local frequency",
        value: frequency,
        detail: `${input.nearbyReports30d} reports within 300 m in the last 30 days`
      },
      {
        label: "Location weight",
        value: centrality,
        detail: `${distanceKm.toFixed(1)} km from city centre`
      }
    ]
  };
}
function recommendDepartment(category, departments) {
  const meta = CATEGORIES.find((c) => c.key === category);
  if (!meta) return { departmentId: null, confidence: 0, reason: "Unknown category" };
  const direct = departments.find((d) => d.category === meta.departmentCategory);
  if (direct) {
    return {
      departmentId: direct.id,
      confidence: 0.82,
      reason: `Category "${meta.label}" maps to ${direct.name}`
    };
  }
  const fallback = departments.find((d) => d.category === "other") ?? departments[0];
  return fallback ? { departmentId: fallback.id, confidence: 0.4, reason: `No direct department; routed to ${fallback.name}` } : { departmentId: null, confidence: 0, reason: "No departments configured for this city" };
}
function normalize(text) {
  return text.toLowerCase().replace(/[^a-z0-9\u0900-\u097f\s]/g, " ").replace(/\s+/g, " ").trim();
}
function trigrams(text) {
  const padded = ` ${normalize(text)} `;
  const grams = /* @__PURE__ */ new Set();
  for (let i = 0; i < padded.length - 2; i++) grams.add(padded.slice(i, i + 3));
  return grams;
}
function textSimilarity(a, b) {
  const A = trigrams(a);
  const B = trigrams(b);
  if (!A.size || !B.size) return 0;
  let shared = 0;
  for (const g of A) if (B.has(g)) shared++;
  return shared / (A.size + B.size - shared);
}
function scoreDuplicate(input, candidate) {
  const distance = haversine(input.lat, input.lng, candidate.lat, candidate.lng);
  const sim = textSimilarity(`${input.title} ${input.description}`, `${candidate.title} ${candidate.description}`);
  const distanceScore = Math.max(0, 1 - distance / 350);
  const sameCategory = input.category === candidate.category ? 1 : 0;
  const score = 0.55 * sim + 0.33 * distanceScore + 0.12 * sameCategory;
  return {
    reportId: candidate.id,
    score: Math.round(score * 100) / 100,
    distanceMetres: Math.round(distance),
    textSimilarity: Math.round(sim * 100) / 100,
    title: candidate.title
  };
}
var AUTO_MERGE_THRESHOLD = 0.86;
var REVIEW_THRESHOLD = 0.55;
var AUTO_MERGE_MAX_METRES = 60;
function summarizeReport(input) {
  const meta = CATEGORIES.find((c) => c.key === input.category);
  const clean = input.description.replace(/\s+/g, " ").trim();
  const firstSentence = clean.split(/(?<=[.!?])\s/)[0] ?? clean;
  const trimmed = firstSentence.length > 190 ? `${firstSentence.slice(0, 187)}...` : firstSentence;
  const place = input.address ? ` at ${input.address}` : "";
  return `${meta?.label ?? input.category} issue${place}. ${trimmed} Reported severity: ${input.severity}. Citizen support: ${input.votes} upvote(s).`;
}
function suggestCategory(text, fallback = "other") {
  const haystack = ` ${normalize(text)} `;
  let best = { category: fallback, hits: 0 };
  for (const meta of CATEGORIES) {
    let hits = 0;
    for (const kw of meta.keywords) if (haystack.includes(normalize(kw))) hits++;
    if (hits > best.hits) best = { category: meta.key, hits };
  }
  return {
    category: best.category,
    confidence: best.hits ? Math.min(0.9, 0.45 + best.hits * 0.15) : 0
  };
}

// worker/routes/reports.ts
var reports = new Hono3();
var BLOCKED_WORDS = ["idiot", "stupid", "moron", "bastard", "scamster", "chutiya", "madarchod", "bhenchod"];
function moderateText(body) {
  const lower = body.toLowerCase();
  for (const word of BLOCKED_WORDS) {
    if (new RegExp(`\\b${word}`, "i").test(lower)) return "Comment contains abusive language.";
  }
  if ((body.match(/https?:\/\//g) ?? []).length > 1) return "Comments may contain at most one link.";
  if (/(.)\1{12,}/.test(body)) return "Comment looks like spam (repeated characters).";
  return null;
}
async function runAnalysis(env, report, options = { reporterId: "" }) {
  const city = await env.DB.prepare(`SELECT center_lat, center_lng FROM cities WHERE id = ?`).bind(report.city_id).first();
  const box = bbox(report.lat, report.lng, 300);
  const nearby = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM reports
      WHERE category = ? AND id != ? AND merged_into_id IS NULL
        AND lat BETWEEN ? AND ? AND lng BETWEEN ? AND ?
        AND created_at >= datetime('now', '-30 day')`
  ).bind(report.category, report.id, box.minLat, box.maxLat, box.minLng, box.maxLng).first();
  const departments = await env.DB.prepare(
    `SELECT id, name, category FROM departments WHERE city_id = ? AND is_active = 1`
  ).bind(report.city_id).all();
  const priority = estimatePriority({
    title: report.title,
    description: report.description,
    category: report.category,
    severity: report.severity,
    lat: report.lat,
    lng: report.lng,
    cityCenter: { lat: city?.center_lat ?? report.lat, lng: city?.center_lng ?? report.lng },
    votes: options.votes ?? 0,
    nearbyReports30d: Number(nearby?.n ?? 0)
  });
  const dept = recommendDepartment(report.category, departments.results);
  const near = await env.DB.prepare(
    `SELECT id, title, description, category, lat, lng FROM reports
      WHERE city_id = ? AND id != ? AND merged_into_id IS NULL
        AND lat BETWEEN ? AND ? AND lng BETWEEN ? AND ?
      ORDER BY created_at DESC LIMIT 25`
  ).bind(report.city_id, report.id, box.minLat, box.maxLat, box.minLng, box.maxLng).all();
  const candidates = near.results.map(
    (c) => scoreDuplicate(
      { title: report.title, description: report.description, category: report.category, lat: report.lat, lng: report.lng },
      { id: c.id, title: c.title, description: c.description, category: c.category, lat: c.lat, lng: c.lng }
    )
  ).filter((c) => c.score >= REVIEW_THRESHOLD).sort((a, b) => b.score - a.score).slice(0, 5);
  const summary = summarizeReport({
    title: report.title,
    description: report.description,
    category: report.category,
    severity: report.severity,
    address: report.address,
    votes: options.votes ?? 0
  });
  const analysisNote = "Rule-based assist: priority scoring, department routing, text-similarity duplicate matching. Image recognition and speech-to-text are not configured on this deployment, so no visual or audio conclusion is claimed.";
  const id = nid("ai");
  await env.DB.prepare(
    `INSERT INTO ai_analysis (id, report_id, priority_score, priority_label, factors, department_id,
      department_confidence, summary, duplicate_candidates, transcript, analysis_note, review_state, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, 'pending', ?)`
  ).bind(
    id,
    report.id,
    priority.score,
    priority.label,
    JSON.stringify(priority.factors),
    dept.departmentId,
    dept.confidence,
    summary,
    JSON.stringify(candidates),
    analysisNote,
    nowIso()
  ).run();
  await env.DB.prepare(
    `UPDATE reports SET priority_score = ?, priority_label = ?, updated_at = ? WHERE id = ?`
  ).bind(priority.score, priority.label, nowIso(), report.id).run();
  return { id, priority, department: dept, candidates, summary, analysisNote };
}
async function mergeIntoCanonical(env, canonicalId, memberId, confidence, mode, actor) {
  const groupId = nid("dup");
  const existingGroup = await env.DB.prepare(
    `SELECT id FROM duplicate_groups WHERE canonical_report_id = ? AND status = 'active'`
  ).bind(canonicalId).first();
  const group = existingGroup?.id ?? groupId;
  if (!existingGroup) {
    await env.DB.prepare(
      `INSERT INTO duplicate_groups (id, canonical_report_id, mode, confidence, status, note, created_by, created_at)
       VALUES (?, ?, ?, ?, 'active', ?, ?, ?)`
    ).bind(group, canonicalId, mode, confidence, mode === "auto" ? "Automatic high-confidence duplicate merge" : "Manual merge by authority", actor?.id ?? null, nowIso()).run();
  }
  await env.DB.prepare(
    `INSERT INTO duplicate_group_members (id, group_id, report_id, similarity) VALUES (?, ?, ?, ?)`
  ).bind(nid("dgm"), group, memberId, confidence).run();
  await env.DB.prepare(
    `UPDATE reports SET merged_into_id = ?, updated_at = ? WHERE id = ? AND merged_into_id IS NULL`
  ).bind(canonicalId, nowIso(), memberId).run();
  await env.DB.prepare(`UPDATE reports SET duplicate_count = duplicate_count + 1 WHERE id = ?`).bind(canonicalId).run();
  return group;
}
reports.post("/", async (c) => {
  const user = currentUser(c);
  const ip = clientIp(c.req.raw);
  if (!await rateLimit(c.env, `report:${user.id}`, 10, 3600)) {
    throw new HttpError(429, "You have submitted several reports in the last hour. Please try again later.");
  }
  if (!await rateLimit(c.env, `report-ip:${ip}`, 20, 3600)) {
    throw new HttpError(429, "Too many reports from this network. Please try again later.");
  }
  const parsed = reportSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const body = parsed.data;
  const cities = await c.env.DB.prepare(`SELECT id, name, center_lat, center_lng FROM cities WHERE is_active = 1`).all();
  if (!cities.results.length) throw new HttpError(500, "No cities configured.");
  let matched = cities.results[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const candidate of cities.results) {
    const distance = haversine(body.lat, body.lng, candidate.center_lat, candidate.center_lng);
    if (distance < bestDistance) {
      bestDistance = distance;
      matched = candidate;
    }
  }
  const { nextReportTicket: nextReportTicket2 } = await Promise.resolve().then(() => (init_lib(), lib_exports));
  const ticketNo = await nextReportTicket2(c.env);
  const id = nid("rep");
  const now = nowIso();
  await c.env.DB.prepare(
    `INSERT INTO reports (id, ticket_no, title, description, category, severity, status, priority_label,
      priority_score, city_id, department_id, reporter_id, address, lat, lng, is_public, is_suspicious,
      merged_into_id, duplicate_count, reopened_count, resolved_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'submitted', 'medium', 0, ?, NULL, ?, ?, ?, ?, ?, 0, NULL, 0, 0, NULL, ?, ?)`
  ).bind(
    id,
    ticketNo,
    body.title,
    body.description,
    body.category,
    body.severity,
    matched.id,
    user.id,
    body.address || null,
    body.lat,
    body.lng,
    body.isPublic ? 1 : 0,
    now,
    now
  ).run();
  await c.env.DB.prepare(
    `INSERT INTO locations (id, report_id, lat, lng, accuracy, source, address, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(nid("loc"), id, body.lat, body.lng, body.accuracy ?? null, body.locationSource, body.address || null, now).run();
  await addStatus(c.env, id, null, "submitted", "Report received by CityCare.", user);
  const analysis = await runAnalysis(c.env, {
    id,
    title: body.title,
    description: body.description,
    category: body.category,
    severity: body.severity,
    lat: body.lat,
    lng: body.lng,
    city_id: matched.id,
    address: body.address || null
  }, { votes: 0, reporterId: user.id });
  let mergedInto = null;
  const best = analysis.candidates[0];
  if (best && best.score >= AUTO_MERGE_THRESHOLD && best.distanceMetres <= AUTO_MERGE_MAX_METRES) {
    await mergeIntoCanonical(c.env, best.reportId, id, best.score, "auto", null);
    mergedInto = best.reportId;
    await notify(
      c.env,
      user.id,
      "Report linked to an existing issue",
      `Your report ${ticketNo} was merged into ${best.title} (${best.distanceMetres} m away, ${Math.round(best.score * 100)}% text/location similarity). Authorities can reverse this merge.`,
      "duplicate",
      best.reportId
    );
  } else {
    await notify(c.env, user.id, "Report received", `Your report ${ticketNo} is now in the queue for review.`, "report", id);
  }
  await audit(c.env, user, "report.create", "report", id, { ticketNo, category: body.category, mergedInto }, ip);
  const row = await loadReport(c.env, id, user);
  const created = mapReport(row, user);
  if (!mergedInto) {
    const admins = await c.env.DB.prepare(
      `SELECT id FROM users WHERE role IN ('admin','officer') AND is_active = 1 AND (city_id = ? OR role = 'super_admin')`
    ).bind(matched.id).all();
    for (const a of admins.results.slice(0, 40)) {
      await notify(c.env, a.id, "New civic report", `${ticketNo} \xB7 ${titleCase(body.category)} \u2014 ${body.title}`, "queue", id);
    }
  }
  return c.json(
    {
      report: created,
      analysis: {
        priority: analysis.priority,
        department: { id: analysis.department.departmentId, confidence: analysis.department.confidence, reason: analysis.department.reason },
        duplicates: analysis.candidates,
        summary: analysis.summary,
        autoMergedInto: mergedInto,
        note: analysis.analysisNote
      }
    },
    201
  );
});
function titleCase(value) {
  return value.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
}
reports.get("/mine", async (c) => {
  const user = currentUser(c);
  const url = new URL(c.req.url);
  const status = url.searchParams.get("status");
  const rows = await c.env.DB.prepare(
    `${REPORT_SELECT} WHERE r.reporter_id = ? ${status ? "AND r.status = ?" : ""} ORDER BY r.created_at DESC`
  ).bind(...status ? [user.id, status] : [user.id]).all();
  return c.json({ reports: rows.results.map((r) => mapReport(r, user)) });
});
reports.get("/:id", async (c) => {
  const user = c.get("user");
  const row = await loadReport(c.env, c.req.param("id"), user);
  assertCanView(row, user);
  const [media2, history, comments, evidence, ai2] = await Promise.all([
    loadMedia(c.env, row.id),
    loadHistory(c.env, row.id),
    loadComments(c.env, row.id, user),
    loadEvidence(c.env, row.id),
    loadAi(c.env, row.id)
  ]);
  const assignment = await c.env.DB.prepare(
    `SELECT a.id, a.note, a.created_at, d.name AS department_name, u.full_name AS officer_name
       FROM assignments a LEFT JOIN departments d ON d.id = a.department_id LEFT JOIN users u ON u.id = a.officer_id
      WHERE a.report_id = ? ORDER BY a.created_at DESC`
  ).bind(row.id).all();
  const feedback = await c.env.DB.prepare(
    `SELECT rating, comment, created_at FROM feedback WHERE report_id = ? LIMIT 1`
  ).bind(row.id).first();
  return c.json({
    report: mapReport(row, user),
    media: media2,
    history,
    comments,
    evidence,
    ai: ai2,
    assignments: assignment.results.map((a) => ({
      id: a.id,
      note: a.note,
      createdAt: a.created_at,
      departmentName: a.department_name,
      officerName: a.officer_name
    })),
    feedback: feedback ? { rating: feedback.rating, comment: feedback.comment } : null,
    permissions: {
      canModerate: isAuthority(user),
      canReopen: Boolean(user && user.id === row.reporter_id && ["resolved", "in_progress"].includes(row.status))
    }
  });
});
reports.post("/:id/reopen", async (c) => {
  const user = currentUser(c);
  const row = await loadReport(c.env, c.req.param("id"), user);
  if (row.reporter_id !== user.id) throw new HttpError(403, "Only the reporter can reopen this issue.");
  if (!["resolved", "in_progress"].includes(row.status)) {
    throw new HttpError(400, "Only resolved or in-progress reports can be reopened.");
  }
  await c.env.DB.prepare(
    `UPDATE reports SET status = 'reopened', reopened_count = reopened_count + 1, resolved_at = NULL, updated_at = ? WHERE id = ?`
  ).bind(nowIso(), row.id).run();
  await addStatus(c.env, row.id, row.status, "reopened", "Citizen reported that the issue is not resolved.", user);
  const officers = await c.env.DB.prepare(
    `SELECT officer_id FROM assignments WHERE report_id = ? AND is_active = 1 AND officer_id IS NOT NULL`
  ).bind(row.id).all();
  for (const o of officers.results) {
    await notify(c.env, o.officer_id, "Issue reopened", `${row.ticket_no} was reopened by the citizen.`, "reopen", row.id);
  }
  const admins = await c.env.DB.prepare(
    `SELECT id FROM users WHERE role IN ('admin','super_admin') AND is_active = 1 AND (city_id = ? OR role = 'super_admin')`
  ).bind(row.city_id).all();
  for (const a of admins.results) {
    await notify(c.env, a.id, "Issue reopened", `${row.ticket_no} was reopened by the citizen.`, "reopen", row.id);
  }
  await audit(c.env, user, "report.reopen", "report", row.id, { previous: row.status }, clientIp(c.req.raw));
  return c.json({ ok: true, status: "reopened" });
});
reports.post("/:id/vote", async (c) => {
  const user = currentUser(c);
  const row = await loadReport(c.env, c.req.param("id"), user);
  assertCanView(row, user);
  const existing = await c.env.DB.prepare(`SELECT id FROM votes WHERE report_id = ? AND user_id = ?`).bind(row.id, user.id).first();
  if (existing) {
    await c.env.DB.prepare(`DELETE FROM votes WHERE id = ?`).bind(existing.id).run();
    return c.json({ voted: false });
  }
  await c.env.DB.prepare(`INSERT INTO votes (id, report_id, user_id, created_at) VALUES (?, ?, ?, ?)`).bind(nid("vot"), row.id, user.id, nowIso()).run();
  const count = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM votes WHERE report_id = ?`).bind(row.id).first();
  return c.json({ voted: true, voteCount: Number(count?.n ?? 0) });
});
reports.post("/:id/comments", async (c) => {
  const user = currentUser(c);
  const ip = clientIp(c.req.raw);
  if (!await rateLimit(c.env, `comment:${user.id}`, 6, 600)) {
    throw new HttpError(429, "You are commenting too quickly. Please wait a few minutes.");
  }
  const row = await loadReport(c.env, c.req.param("id"), user);
  assertCanView(row, user);
  const parsed = commentSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const reason = moderateText(parsed.data.body);
  if (reason) throw new HttpError(400, reason);
  const isOfficial = isAuthority(user);
  await c.env.DB.prepare(
    `INSERT INTO comments (id, report_id, user_id, body, is_official, is_hidden, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`
  ).bind(nid("cmt"), row.id, user.id, parsed.data.body, isOfficial ? 1 : 0, nowIso()).run();
  if (row.reporter_id !== user.id) {
    await notify(
      c.env,
      row.reporter_id,
      isOfficial ? "Official update on your report" : "New comment on your report",
      `${user.fullName}: ${parsed.data.body.slice(0, 120)}`,
      "comment",
      row.id
    );
  }
  await audit(c.env, user, "report.comment", "report", row.id, { ip }, ip);
  return c.json({ ok: true });
});
reports.post("/:id/feedback", async (c) => {
  const user = currentUser(c);
  const row = await loadReport(c.env, c.req.param("id"), user);
  if (row.reporter_id !== user.id) throw new HttpError(403, "Only the reporter can leave feedback.");
  if (row.status !== "resolved") throw new HttpError(400, "Feedback is available after the issue is resolved.");
  const body = await readJson(c.req.raw);
  const rating = Number(body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new HttpError(400, "Rating must be 1-5.");
  await c.env.DB.prepare(
    `INSERT INTO feedback (id, report_id, user_id, rating, comment, created_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(report_id, user_id) DO UPDATE SET rating = excluded.rating, comment = excluded.comment`
  ).bind(nid("fbk"), row.id, user.id, rating, (body.comment ?? "").slice(0, 500), nowIso()).run();
  await audit(c.env, user, "report.feedback", "report", row.id, { rating }, clientIp(c.req.raw));
  return c.json({ ok: true });
});
var reports_default = reports;

// worker/routes/public.ts
init_lib();
var pub = new Hono3();
async function votedIds(env, viewer, ids) {
  const voted = /* @__PURE__ */ new Set();
  if (!viewer || !ids.length) return voted;
  const placeholders = ids.map(() => "?").join(",");
  const { results } = await env.DB.prepare(
    `SELECT report_id FROM votes WHERE user_id = ? AND report_id IN (${placeholders})`
  ).bind(viewer.id, ...ids).all();
  for (const row of results) voted.add(row.report_id);
  return voted;
}
pub.get("/stats", async (c) => {
  const row = await c.env.DB.prepare(
    `SELECT
       COUNT(*) AS total,
       SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved,
       SUM(CASE WHEN status != 'resolved' THEN 1 ELSE 0 END) AS pending,
       SUM(CASE WHEN status IN ('assigned','in_progress') THEN 1 ELSE 0 END) AS in_progress,
       SUM(CASE WHEN status = 'reopened' THEN 1 ELSE 0 END) AS reopened
     FROM reports WHERE merged_into_id IS NULL`
  ).first();
  const cities = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM cities WHERE is_active = 1`).first();
  const citizens = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM users WHERE role = 'citizen'`).first();
  const avg = await c.env.DB.prepare(
    `SELECT AVG(julianday(resolved_at) - julianday(created_at)) AS days FROM reports WHERE status = 'resolved' AND resolved_at IS NOT NULL`
  ).first();
  const byCategory = await c.env.DB.prepare(
    `SELECT category, COUNT(*) AS n FROM reports WHERE merged_into_id IS NULL GROUP BY category ORDER BY n DESC`
  ).all();
  return c.json({
    total: Number(row?.total ?? 0),
    resolved: Number(row?.resolved ?? 0),
    pending: Number(row?.pending ?? 0),
    inProgress: Number(row?.in_progress ?? 0),
    reopened: Number(row?.reopened ?? 0),
    cities: Number(cities?.n ?? 0),
    citizens: Number(citizens?.n ?? 0),
    avgResolutionDays: avg?.days ? Math.round(avg.days * 10) / 10 : null,
    byCategory: byCategory.results.map((r) => ({ category: r.category, count: Number(r.n) }))
  });
});
pub.get("/cities", async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT id, name, state, slug, center_lat, center_lng, default_zoom FROM cities WHERE is_active = 1 ORDER BY name`
  ).all();
  return c.json({
    cities: rows.results.map((r) => ({
      id: r.id,
      name: r.name,
      state: r.state,
      slug: r.slug,
      centerLat: r.center_lat,
      centerLng: r.center_lng,
      defaultZoom: r.default_zoom
    }))
  });
});
pub.get("/departments", async (c) => {
  const cityId = new URL(c.req.url).searchParams.get("cityId");
  const rows = await c.env.DB.prepare(
    `${cityId ? "SELECT * FROM departments WHERE city_id = ? AND is_active = 1 ORDER BY name" : "SELECT * FROM departments WHERE is_active = 1 ORDER BY name"}`
  ).bind(...cityId ? [cityId] : []).all();
  return c.json({
    departments: rows.results.map((d) => ({
      id: d.id,
      cityId: d.city_id,
      name: d.name,
      category: d.category,
      headName: d.head_name,
      contactEmail: d.contact_email
    }))
  });
});
pub.get("/reports", async (c) => {
  const url = new URL(c.req.url);
  const { limit, offset } = parsePaging(url, 200, 500);
  const cityId = url.searchParams.get("cityId");
  const category = url.searchParams.get("category");
  const status = url.searchParams.get("status");
  const priority = url.searchParams.get("priority");
  const departmentId = url.searchParams.get("departmentId");
  const scope = url.searchParams.get("scope");
  const lat = Number(url.searchParams.get("lat"));
  const lng = Number(url.searchParams.get("lng"));
  const radius = Number(url.searchParams.get("radius") ?? 5e3);
  const filters = ["r.is_public = 1", "r.merged_into_id IS NULL"];
  const binds = [];
  if (cityId) {
    filters.push("r.city_id = ?");
    binds.push(cityId);
  }
  if (category) {
    filters.push("r.category = ?");
    binds.push(category);
  }
  if (status) {
    filters.push("r.status = ?");
    binds.push(status);
  }
  if (priority) {
    filters.push("r.priority_label = ?");
    binds.push(priority);
  }
  if (departmentId) {
    filters.push("r.department_id = ?");
    binds.push(departmentId);
  }
  if (scope === "nearby" && Number.isFinite(lat) && Number.isFinite(lng)) {
    const latDelta = radius / 111320;
    const lngDelta = radius / (111320 * Math.max(0.2, Math.cos(lat * Math.PI / 180)));
    filters.push("r.lat BETWEEN ? AND ? AND r.lng BETWEEN ? AND ?");
    binds.push(lat - latDelta, lat + latDelta, lng - lngDelta, lng + lngDelta);
  }
  const rows = await c.env.DB.prepare(
    `${REPORT_SELECT} WHERE ${filters.join(" AND ")} ORDER BY r.created_at DESC LIMIT ? OFFSET ?`
  ).bind(...binds, limit, offset).all();
  const viewer = c.get("user");
  const voted = await votedIds(c.env, viewer, rows.results.map((r) => r.id));
  return c.json({
    reports: rows.results.map((r) => mapReport({ ...r, has_voted: voted.has(r.id) ? 1 : 0 }, viewer))
  });
});
pub.get("/feed", async (c) => {
  const url = new URL(c.req.url);
  const cityId = url.searchParams.get("cityId");
  const sort = url.searchParams.get("sort") ?? "recent";
  const rows = await c.env.DB.prepare(
    `${REPORT_SELECT}
      WHERE r.is_public = 1 AND r.merged_into_id IS NULL
        ${cityId ? "AND r.city_id = ?" : ""}
      ORDER BY ${sort === "votes" ? "(SELECT COUNT(*) FROM votes v WHERE v.report_id = r.id) DESC, r.created_at DESC" : "r.created_at DESC"}
      LIMIT 40`
  ).bind(...cityId ? [cityId] : []).all();
  const viewer = c.get("user");
  const voted = await votedIds(c.env, viewer, rows.results.map((r) => r.id));
  return c.json({
    reports: rows.results.map((r) => mapReport({ ...r, has_voted: voted.has(r.id) ? 1 : 0 }, viewer))
  });
});
pub.get("/reports/:id", async (c) => {
  const row = await c.env.DB.prepare(`${REPORT_SELECT} WHERE r.id = ? AND r.is_public = 1`).bind(c.req.param("id")).first();
  if (!row) return c.json({ error: "Report not found." }, 404);
  const comments = await c.env.DB.prepare(
    `SELECT cm.id, cm.body, cm.is_official, cm.created_at, u.full_name AS author_name, u.role AS author_role
       FROM comments cm JOIN users u ON u.id = cm.user_id
      WHERE cm.report_id = ? AND cm.is_hidden = 0 ORDER BY cm.created_at ASC`
  ).bind(row.id).all();
  const history = await c.env.DB.prepare(
    `SELECT h.to_status, h.note, h.created_at, u.full_name AS actor_name
       FROM report_status_history h LEFT JOIN users u ON u.id = h.actor_id
      WHERE h.report_id = ? ORDER BY h.created_at`
  ).bind(row.id).all();
  return c.json({
    report: mapReport(row, null),
    comments: comments.results.map((x) => ({
      id: x.id,
      body: x.body,
      isOfficial: Boolean(x.is_official),
      createdAt: x.created_at,
      authorName: x.author_name,
      authorRole: x.author_role
    })),
    history: history.results.map((x) => ({
      toStatus: x.to_status,
      note: x.note,
      createdAt: x.created_at,
      actorName: x.actor_name ?? "CityCare"
    }))
  });
});
var public_default = pub;

// worker/routes/authority.ts
init_lib();
var authority = new Hono3();
authority.use("*", requireRole(...AUTHORITY));
function cityFilter(user) {
  if (user.role === "super_admin") return { clause: "", binds: [] };
  if (user.cityId) return { clause: " AND r.city_id = ?", binds: [user.cityId] };
  return { clause: " AND 1 = 0", binds: [] };
}
authority.get("/summary", async (c) => {
  const user = currentUser(c);
  const scope = cityFilter(user);
  const counts = await c.env.DB.prepare(
    `SELECT status, COUNT(*) AS n FROM reports r WHERE merged_into_id IS NULL ${scope.clause} GROUP BY status`
  ).bind(...scope.binds).all();
  const assignedToMe = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM reports r JOIN assignments a ON a.report_id = r.id AND a.is_active = 1
      WHERE a.officer_id = ? AND r.status != 'resolved' AND r.merged_into_id IS NULL`
  ).bind(user.id).first();
  const priorityCounts = await c.env.DB.prepare(
    `SELECT priority_label AS label, COUNT(*) AS n FROM reports r
      WHERE merged_into_id IS NULL AND status != 'resolved' ${scope.clause} GROUP BY priority_label`
  ).bind(...scope.binds).all();
  const avg = await c.env.DB.prepare(
    `SELECT AVG(julianday(resolved_at) - julianday(created_at)) AS days FROM reports r
      WHERE status = 'resolved' AND resolved_at IS NOT NULL ${scope.clause}`
  ).bind(...scope.binds).first();
  const suspicious = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM reports r WHERE is_suspicious = 1 ${scope.clause}`
  ).bind(...scope.binds).first();
  const duplicates = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM duplicate_groups WHERE status = 'active'`
  ).first();
  const departmentLoad = await c.env.DB.prepare(
    `SELECT d.id, d.name, COUNT(r.id) AS open_reports
       FROM departments d LEFT JOIN reports r ON r.department_id = d.id AND r.status != 'resolved' AND r.merged_into_id IS NULL
      WHERE d.is_active = 1 ${user.role === "super_admin" ? "" : "AND d.city_id = ?"}
      GROUP BY d.id ORDER BY open_reports DESC`
  ).bind(...user.role === "super_admin" ? [] : [user.cityId ?? ""]).all();
  return c.json({
    statusCounts: Object.fromEntries(counts.results.map((r) => [r.status, Number(r.n)])),
    priorityCounts: Object.fromEntries(priorityCounts.results.map((r) => [r.label, Number(r.n)])),
    assignedToMe: Number(assignedToMe?.n ?? 0),
    avgResolutionDays: avg?.days ? Math.round(avg.days * 10) / 10 : null,
    suspicious: Number(suspicious?.n ?? 0),
    activeDuplicateGroups: Number(duplicates?.n ?? 0),
    departmentLoad: departmentLoad.results.map((d) => ({
      id: d.id,
      name: d.name,
      openReports: Number(d.open_reports)
    }))
  });
});
authority.get("/reports", async (c) => {
  const user = currentUser(c);
  const url = new URL(c.req.url);
  const scope = cityFilter(user);
  const filters = [url.searchParams.get("includeMerged") === "1" ? "1 = 1" : "r.merged_into_id IS NULL"];
  const binds = [];
  if (user.role === "officer") {
    if (url.searchParams.get("scope") === "mine") {
      filters.push(
        `(r.department_id = ? OR r.id IN (SELECT report_id FROM assignments WHERE officer_id = ? AND is_active = 1))`
      );
      binds.push(user.departmentId ?? "", user.id);
    } else {
      filters.push("r.department_id = ?");
      binds.push(user.departmentId ?? "");
    }
  }
  for (const [param, column] of [
    ["status", "r.status"],
    ["category", "r.category"],
    ["priority", "r.priority_label"],
    ["departmentId", "r.department_id"]
  ]) {
    const value = url.searchParams.get(param);
    if (value) {
      filters.push(`${column} = ?`);
      binds.push(value);
    }
  }
  if (url.searchParams.get("suspicious") === "1") filters.push("r.is_suspicious = 1");
  const q = url.searchParams.get("q");
  if (q) {
    filters.push("(r.title LIKE ? OR r.ticket_no LIKE ? OR r.address LIKE ?)");
    binds.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  const rows = await c.env.DB.prepare(
    `${REPORT_SELECT} WHERE ${filters.join(" AND ")} ${scope.clause} ORDER BY r.priority_score DESC, r.created_at DESC LIMIT 200`
  ).bind(...binds, ...scope.binds).all();
  return c.json({ reports: rows.results.map((r) => mapReport(r, user)) });
});
authority.get("/officers", async (c) => {
  const user = currentUser(c);
  const rows = await c.env.DB.prepare(
    `SELECT u.id, u.full_name, u.email, u.department_id, d.name AS department_name
       FROM users u LEFT JOIN departments d ON d.id = u.department_id
      WHERE u.role = 'officer' AND u.is_active = 1 ${user.role === "super_admin" ? "" : "AND u.city_id = ?"}
      ORDER BY u.full_name`
  ).bind(...user.role === "super_admin" ? [] : [user.cityId ?? ""]).all();
  return c.json({
    officers: rows.results.map((o) => ({
      id: o.id,
      fullName: o.full_name,
      email: o.email,
      departmentId: o.department_id,
      departmentName: o.department_name
    }))
  });
});
authority.patch("/reports/:id/status", async (c) => {
  const user = currentUser(c);
  const report = await loadReport(c.env, c.req.param("id"), user);
  if (user.role !== "super_admin" && user.cityId && report.city_id !== user.cityId) {
    throw new HttpError(403, "This report is outside your city.");
  }
  if (user.role === "officer") {
    const allowed = await c.env.DB.prepare(
      `SELECT 1 AS ok FROM assignments WHERE report_id = ? AND is_active = 1 AND (officer_id = ? OR department_id = ?)`
    ).bind(report.id, user.id, user.departmentId ?? "").first();
    const sameDept = report.department_id && report.department_id === user.departmentId;
    if (!allowed && !sameDept) throw new HttpError(403, "This report is not assigned to you.");
  }
  if (user.role === "admin" && report.city_id !== user.cityId) {
    throw new HttpError(403, "This report is outside your city.");
  }
  const parsed = statusSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const { status, note } = parsed.data;
  if (status === report.status) throw new HttpError(400, `Report is already ${status.replace("_", " ")}.`);
  const resolvedAt = status === "resolved" ? nowIso() : null;
  await c.env.DB.prepare(`UPDATE reports SET status = ?, resolved_at = ?, updated_at = ? WHERE id = ?`).bind(status, resolvedAt, nowIso(), report.id).run();
  await addStatus(c.env, report.id, report.status, status, note || null, user);
  const label = status.replace("_", " ");
  await notify(
    c.env,
    report.reporter_id,
    `Report ${label}`,
    `${report.ticket_no} is now ${label}.${note ? ` Official note: ${note}` : ""}`,
    "status",
    report.id
  );
  await audit(c.env, user, "report.status", "report", report.id, { from: report.status, to: status, note }, clientIp(c.req.raw));
  return c.json({ ok: true, status });
});
authority.patch("/reports/:id/assign", async (c) => {
  const user = currentUser(c);
  if (!["admin", "super_admin"].includes(user.role)) throw new HttpError(403, "Only administrators can assign reports.");
  const report = await loadReport(c.env, c.req.param("id"), user);
  if (user.role === "admin" && report.city_id !== user.cityId) throw new HttpError(403, "This report is outside your city.");
  const parsed = assignSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const { departmentId, officerId, note } = parsed.data;
  const dept = await c.env.DB.prepare(`SELECT id, name, city_id FROM departments WHERE id = ? AND is_active = 1`).bind(departmentId).first();
  if (!dept) throw new HttpError(404, "Department not found.");
  if (dept.city_id !== report.city_id) throw new HttpError(400, "Department belongs to a different city.");
  let officerName = null;
  if (officerId) {
    const officer = await c.env.DB.prepare(
      `SELECT id, full_name FROM users WHERE id = ? AND role = 'officer' AND is_active = 1`
    ).bind(officerId).first();
    if (!officer) throw new HttpError(404, "Officer not found.");
    officerName = officer.full_name;
  }
  await c.env.DB.prepare(`UPDATE assignments SET is_active = 0, closed_at = ? WHERE report_id = ? AND is_active = 1`).bind(nowIso(), report.id).run();
  await c.env.DB.prepare(
    `INSERT INTO assignments (id, report_id, department_id, officer_id, assigned_by, note, is_active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
  ).bind(nid("asg"), report.id, departmentId, officerId ?? null, user.id, note || null, nowIso()).run();
  const nextStatus = ["submitted", "under_review", "reopened"].includes(report.status) ? "assigned" : report.status;
  await c.env.DB.prepare(`UPDATE reports SET department_id = ?, status = ?, updated_at = ? WHERE id = ?`).bind(departmentId, nextStatus, nowIso(), report.id).run();
  await addStatus(
    c.env,
    report.id,
    report.status,
    nextStatus,
    note || `Assigned to ${dept.name}${officerName ? ` (${officerName})` : ""}.`,
    user
  );
  if (officerId) {
    await notify(
      c.env,
      officerId,
      "New report assigned",
      `${report.ticket_no} \xB7 ${report.title} \u2014 priority ${report.priority_label}.`,
      "assignment",
      report.id
    );
  }
  await notify(
    c.env,
    report.reporter_id,
    "Report assigned",
    `${report.ticket_no} has been assigned to ${dept.name}${officerName ? ` (${officerName})` : ""}.`,
    "assignment",
    report.id
  );
  await audit(c.env, user, "report.assign", "report", report.id, { departmentId, officerId, note }, clientIp(c.req.raw));
  return c.json({ ok: true, status: nextStatus });
});
authority.patch("/reports/:id/suspicious", async (c) => {
  const user = currentUser(c);
  if (!["admin", "super_admin"].includes(user.role)) throw new HttpError(403, "Only administrators can review reports.");
  const report = await loadReport(c.env, c.req.param("id"), user);
  if (user.role === "admin" && report.city_id !== user.cityId) {
    throw new HttpError(403, "This report is outside your city.");
  }
  const parsed = suspiciousSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  await c.env.DB.prepare(`UPDATE reports SET is_suspicious = ?, suspicious_reason = ?, updated_at = ? WHERE id = ?`).bind(parsed.data.isSuspicious ? 1 : 0, parsed.data.reason || null, nowIso(), report.id).run();
  if (parsed.data.isSuspicious) {
    await notify(
      c.env,
      report.reporter_id,
      "Report flagged for review",
      `${report.ticket_no} was flagged by an administrator: ${parsed.data.reason || "pending verification"}.`,
      "moderation",
      report.id
    );
  }
  await audit(c.env, user, "report.suspicious", "report", report.id, parsed.data, clientIp(c.req.raw));
  return c.json({ ok: true });
});
var authority_default = authority;

// worker/routes/admin.ts
init_lib();
var admin = new Hono3();
admin.use("*", requireRole("admin", "super_admin"));
admin.get("/users", async (c) => {
  const user = currentUser(c);
  const url = new URL(c.req.url);
  const role = url.searchParams.get("role");
  const q = url.searchParams.get("q");
  const filters = ["1 = 1"];
  const binds = [];
  if (user.role === "admin") {
    filters.push("u.city_id = ?");
    binds.push(user.cityId ?? "");
  }
  if (role) {
    filters.push("u.role = ?");
    binds.push(role);
  }
  if (q) {
    filters.push("(u.full_name LIKE ? OR u.email LIKE ?)");
    binds.push(`%${q}%`, `%${q}%`);
  }
  const rows = await c.env.DB.prepare(
    `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.is_active, u.city_id, u.department_id,
            c.name AS city_name, d.name AS department_name, u.created_at, u.last_login_at
       FROM users u LEFT JOIN cities c ON c.id = u.city_id LEFT JOIN departments d ON d.id = u.department_id
      WHERE ${filters.join(" AND ")} ORDER BY u.created_at DESC LIMIT 200`
  ).bind(...binds).all();
  return c.json({
    users: rows.results.map((u) => ({
      id: u.id,
      fullName: u.full_name,
      email: u.email,
      phone: u.phone,
      role: u.role,
      isActive: Boolean(u.is_active),
      cityId: u.city_id,
      cityName: u.city_name,
      departmentId: u.department_id,
      departmentName: u.department_name,
      createdAt: u.created_at,
      lastLoginAt: u.last_login_at
    }))
  });
});
admin.patch("/users/:id", async (c) => {
  const actor = currentUser(c);
  const target = await c.env.DB.prepare(`SELECT id, role, city_id, department_id FROM users WHERE id = ?`).bind(c.req.param("id")).first();
  if (!target) throw new HttpError(404, "User not found.");
  if (target.id === actor.id) throw new HttpError(400, "You cannot change your own role or status.");
  const parsed = roleSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const { role, cityId, departmentId, isActive } = parsed.data;
  if (actor.role === "admin") {
    if (target.role !== "citizen" && target.role !== "officer") {
      throw new HttpError(403, "City admins can only manage citizens and officers.");
    }
    if (target.city_id !== actor.cityId) throw new HttpError(403, "This user is outside your city.");
    if (role && !["citizen", "officer"].includes(role)) {
      throw new HttpError(403, "City admins cannot grant administrator roles.");
    }
    if (cityId && cityId !== actor.cityId) throw new HttpError(403, "You can only assign users in your city.");
  }
  const nextRole = role ?? target.role;
  const nextCity = cityId === void 0 ? target.city_id : cityId;
  const nextDept = departmentId === void 0 ? target.department_id : departmentId;
  const nextActive = isActive === void 0 ? void 0 : isActive ? 1 : 0;
  if (nextDept) {
    const dept = await c.env.DB.prepare(`SELECT id, city_id FROM departments WHERE id = ?`).bind(nextDept).first();
    if (!dept) throw new HttpError(404, "Department not found.");
    if (nextCity && dept.city_id !== nextCity) {
      throw new HttpError(400, "Department belongs to a different city than the user.");
    }
  }
  if (nextRole === "officer" && !nextDept) {
    throw new HttpError(400, "Officers must belong to a department.");
  }
  await c.env.DB.prepare(
    `UPDATE users SET role = ?, city_id = ?, department_id = ?,
       is_active = COALESCE(?, is_active), updated_at = ? WHERE id = ?`
  ).bind(nextRole, nextCity ?? null, nextDept ?? null, nextActive ?? null, nowIso(), target.id).run();
  if (nextActive === 0) {
    await c.env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(target.id).run();
  }
  await audit(c.env, actor, "user.update", "user", target.id, { role: nextRole, isActive, cityId: nextCity }, clientIp(c.req.raw));
  return c.json({ ok: true });
});
admin.get("/departments", async (c) => {
  const user = currentUser(c);
  const rows = await c.env.DB.prepare(
    `SELECT d.*, (SELECT COUNT(*) FROM reports r WHERE r.department_id = d.id AND r.status != 'resolved') AS open_reports
       FROM departments d ${user.role === "super_admin" ? "" : "WHERE d.city_id = ?"} ORDER BY d.name`
  ).bind(...user.role === "super_admin" ? [] : [user.cityId ?? ""]).all();
  return c.json({
    departments: rows.results.map((d) => ({
      id: d.id,
      cityId: d.city_id,
      name: d.name,
      category: d.category,
      headName: d.head_name,
      contactEmail: d.contact_email,
      isActive: Boolean(d.is_active),
      openReports: Number(d.open_reports)
    }))
  });
});
admin.post("/departments", async (c) => {
  const user = currentUser(c);
  const parsed = departmentSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const body = parsed.data;
  const cityId = user.role === "super_admin" ? body.cityId ?? user.cityId : user.cityId;
  if (!cityId) throw new HttpError(400, "Select a city for this department.");
  const city = await c.env.DB.prepare(`SELECT id FROM cities WHERE id = ?`).bind(cityId).first();
  if (!city) throw new HttpError(404, "City not found.");
  const id = nid("dep");
  await c.env.DB.prepare(
    `INSERT INTO departments (id, city_id, name, category, contact_email, head_name, is_active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
  ).bind(id, cityId, body.name, body.category, body.contactEmail || null, body.headName || null, nowIso()).run();
  await audit(c.env, user, "department.create", "department", id, body, clientIp(c.req.raw));
  return c.json({ id }, 201);
});
admin.patch("/departments/:id", async (c) => {
  const user = currentUser(c);
  const dept = await c.env.DB.prepare(`SELECT id, city_id, is_active FROM departments WHERE id = ?`).bind(c.req.param("id")).first();
  if (!dept) throw new HttpError(404, "Department not found.");
  if (user.role === "admin" && dept.city_id !== user.cityId) throw new HttpError(403, "Department is outside your city.");
  const body = await readJson(c.req.raw);
  await c.env.DB.prepare(
    `UPDATE departments SET name = COALESCE(?, name), head_name = COALESCE(?, head_name),
       contact_email = COALESCE(?, contact_email), is_active = COALESCE(?, is_active) WHERE id = ?`
  ).bind(
    body.name ?? null,
    body.headName ?? null,
    body.contactEmail ?? null,
    body.isActive === void 0 ? null : body.isActive ? 1 : 0,
    dept.id
  ).run();
  await audit(c.env, user, "department.update", "department", dept.id, body, clientIp(c.req.raw));
  return c.json({ ok: true });
});
var superAdmin = new Hono3();
superAdmin.use("*", requireRole("super_admin"));
superAdmin.get("/cities", async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT c.*, (SELECT COUNT(*) FROM reports r WHERE r.city_id = c.id) AS report_count,
            (SELECT COUNT(*) FROM users u WHERE u.city_id = c.id) AS user_count
       FROM cities c ORDER BY c.name`
  ).all();
  return c.json({
    cities: rows.results.map((r) => ({
      id: r.id,
      name: r.name,
      state: r.state,
      slug: r.slug,
      centerLat: r.center_lat,
      centerLng: r.center_lng,
      isActive: Boolean(r.is_active),
      reportCount: Number(r.report_count),
      userCount: Number(r.user_count)
    }))
  });
});
superAdmin.post("/cities", async (c) => {
  const user = currentUser(c);
  const parsed = citySchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const body = parsed.data;
  const slug = body.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const id = nid("cty");
  await c.env.DB.prepare(
    `INSERT INTO cities (id, name, state, slug, center_lat, center_lng, default_zoom, is_active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 12, 1, ?)`
  ).bind(id, body.name, body.state, slug, body.centerLat, body.centerLng, nowIso()).run();
  const starters = [
    { name: "Roads and Infrastructure", category: "roads_potholes" },
    { name: "Sanitation and Waste", category: "garbage_waste" },
    { name: "Water Supply", category: "water_supply" },
    { name: "Drainage and Sewerage", category: "drainage_sewage" },
    { name: "Street Lighting", category: "streetlights" },
    { name: "Pollution Control", category: "pollution" },
    { name: "General Civic Works", category: "other" }
  ];
  await c.env.DB.batch(
    starters.map(
      (d) => c.env.DB.prepare(
        `INSERT INTO departments (id, city_id, name, category, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)`
      ).bind(nid("dep"), id, d.name, d.category, nowIso())
    )
  );
  await audit(c.env, user, "city.create", "city", id, body, clientIp(c.req.raw));
  return c.json({ id, slug }, 201);
});
superAdmin.patch("/cities/:id", async (c) => {
  const user = currentUser(c);
  const body = await readJson(c.req.raw);
  const city = await c.env.DB.prepare(`SELECT id FROM cities WHERE id = ?`).bind(c.req.param("id")).first();
  if (!city) throw new HttpError(404, "City not found.");
  await c.env.DB.prepare(
    `UPDATE cities SET is_active = COALESCE(?, is_active), center_lat = COALESCE(?, center_lat),
       center_lng = COALESCE(?, center_lng), default_zoom = COALESCE(?, default_zoom) WHERE id = ?`
  ).bind(
    body.isActive === void 0 ? null : body.isActive ? 1 : 0,
    body.centerLat ?? null,
    body.centerLng ?? null,
    body.defaultZoom ?? null,
    c.req.param("id")
  ).run();
  await audit(c.env, user, "city.update", "city", c.req.param("id"), body, clientIp(c.req.raw));
  return c.json({ ok: true });
});
superAdmin.get("/audit", async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT * FROM audit_log ORDER BY created_at DESC LIMIT 150`
  ).all();
  return c.json({
    entries: rows.results.map((a) => ({
      id: a.id,
      actorName: a.actor_name,
      action: a.action,
      entityType: a.entity_type,
      entityId: a.entity_id,
      details: a.details,
      ip: a.ip,
      createdAt: a.created_at
    }))
  });
});
superAdmin.get("/overview", async (c) => {
  const cities = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM cities`).first();
  const users = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM users`).first();
  const officers = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM users WHERE role = 'officer'`).first();
  const admins = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM users WHERE role IN ('admin','super_admin')`).first();
  const reports2 = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM reports`).first();
  return c.json({
    cities: Number(cities?.n ?? 0),
    users: Number(users?.n ?? 0),
    officers: Number(officers?.n ?? 0),
    admins: Number(admins?.n ?? 0),
    reports: Number(reports2?.n ?? 0)
  });
});
var admin_default = admin;

// worker/routes/ai.ts
init_lib();

// worker/ai-provider.ts
var ruleBasedProvider = {
  id: "citycare-rules-v1",
  mode: "rule-based",
  model: null
};
function resolveAiProvider(env) {
  const requested = env.AI_PROVIDER ?? null;
  const provider = ruleBasedProvider;
  return {
    provider,
    status: {
      id: provider.id,
      mode: provider.mode,
      model: provider.model,
      externalModelsConfigured: false,
      requestedProvider: requested,
      note: "Priority scoring, department routing, duplicate matching, summarisation and keyword category hints are computed with transparent rules. No trained model, vision API or speech API is connected."
    }
  };
}

// worker/routes/ai.ts
var ai = new Hono3();
ai.get("/capabilities", async (c) => {
  const { status } = resolveAiProvider(c.env);
  return c.json({
    provider: status,
    live: [
      {
        key: "priority",
        label: "AI-based priority estimation",
        status: "live",
        method: "Transparent weighted scoring of severity, category impact, upvotes, nearby report frequency and location centrality."
      },
      {
        key: "department",
        label: "Department recommendation",
        status: "live",
        method: "Category-to-department routing with a confidence score; authorities may override on assignment."
      },
      {
        key: "duplicates",
        label: "Duplicate detection and merging",
        status: "live",
        method: "Trigram text similarity + haversine distance + category match. Auto-merges only above 0.86 similarity within 60 m, flags 0.55+ for review, and every merge is reversible."
      },
      {
        key: "summary",
        label: "Report summarisation",
        status: "live",
        method: "Extractive summary built from the report text and structured fields (no invented facts)."
      },
      {
        key: "category_hint",
        label: "Keyword category suggestion",
        status: "live",
        method: "Keyword matching over the description for an editable suggestion."
      }
    ],
    unavailable: [
      {
        key: "image_detection",
        label: "Image-based civic issue detection",
        status: "not_configured",
        reason: "Requires a vision model endpoint and API key that are not provisioned for this deployment. Photos are stored and shown, but no visual conclusion is generated."
      },
      {
        key: "speech_to_text",
        label: "Voice-to-text transcription",
        status: "not_configured",
        reason: "Audio is stored and playable, but transcription needs a speech model endpoint. The transcript field stays empty rather than being filled with a guess."
      },
      {
        key: "multilingual_nlp",
        label: "Multilingual free-text understanding",
        status: "partial",
        reason: "The interface is translated into 6 languages. The NLP scoring works on Latin script; Indic-script free text is stored and read by officers without machine translation."
      },
      {
        key: "before_after",
        label: "Before/after resolution evidence analysis",
        status: "not_configured",
        reason: "Resolution evidence is stored and shown side by side with the original report, but automated visual comparison requires a vision model and is not claimed."
      }
    ],
    safeguards: [
      "Every AI-assisted decision is labelled and reviewable by an authority.",
      "Only high-confidence duplicates are merged automatically; all merges are reversible.",
      "Uncertain duplicates are flagged for officer review instead of being merged.",
      "AI priority never marks a report as resolved \u2014 only a human authority does."
    ]
  });
});
ai.post("/category-hint", async (c) => {
  const user = currentUser(c);
  if (!await rateLimit(c.env, `category-hint:${user.id}`, 60, 3600)) {
    throw new HttpError(429, "Too many category suggestions. Please try again later.");
  }
  const body = await readJson(c.req.raw);
  const text = (body.text ?? "").slice(0, 2e3);
  if (text.trim().length < 5) throw new HttpError(400, "Add a longer description first.");
  return c.json(suggestCategory(text));
});
ai.post("/reports/:id/analyze", async (c) => {
  const user = currentUser(c);
  const report = await loadReport(c.env, c.req.param("id"), user);
  if (!(AUTHORITY.includes(user.role) || user.id === report.reporter_id)) {
    throw new HttpError(403, "You cannot re-run analysis for this report.");
  }
  const votes = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM votes WHERE report_id = ?`).bind(report.id).first();
  const result = await runAnalysis(
    c.env,
    {
      id: report.id,
      title: report.title,
      description: report.description,
      category: report.category,
      severity: report.severity,
      lat: report.lat,
      lng: report.lng,
      city_id: report.city_id,
      address: report.address
    },
    { votes: Number(votes?.n ?? 0), reporterId: report.reporter_id }
  );
  await audit(c.env, user, "ai.analyze", "report", report.id, { score: result.priority.score }, clientIp(c.req.raw));
  return c.json({
    priority: result.priority,
    department: result.department,
    duplicates: result.candidates,
    summary: result.summary,
    note: result.analysisNote
  });
});
ai.patch("/reports/:id/review", async (c) => {
  const user = currentUser(c);
  if (!AUTHORITY.includes(user.role)) throw new HttpError(403, "Only authorities can review AI output.");
  const report = await loadReport(c.env, c.req.param("id"), user);
  if (user.role === "admin" && report.city_id !== user.cityId) throw new HttpError(403, "Report is outside your city.");
  const parsed = aiReviewSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const analysis = await c.env.DB.prepare(
    `SELECT id FROM ai_analysis WHERE report_id = ? ORDER BY created_at DESC LIMIT 1`
  ).bind(report.id).first();
  if (!analysis) throw new HttpError(404, "No analysis exists for this report.");
  await c.env.DB.prepare(
    `UPDATE ai_analysis SET review_state = ?, reviewed_by = ?, reviewed_at = ?, analysis_note = COALESCE(?, analysis_note) WHERE id = ?`
  ).bind(parsed.data.state, user.id, nowIso(), parsed.data.note || null, analysis.id).run();
  await audit(c.env, user, "ai.review", "report", report.id, parsed.data, clientIp(c.req.raw));
  return c.json({ ok: true, reviewState: parsed.data.state });
});
ai.post("/merge", async (c) => {
  const user = currentUser(c);
  if (!AUTHORITY.includes(user.role)) throw new HttpError(403, "Only authorities can merge reports.");
  const parsed = mergeSchema.safeParse(await readJson(c.req.raw));
  if (!parsed.success) throw new HttpError(400, formatZodError(parsed.error));
  const { canonicalReportId, memberReportIds, note } = parsed.data;
  const canonical = await loadReport(c.env, canonicalReportId, user);
  if (user.role !== "super_admin" && user.cityId && canonical.city_id !== user.cityId) {
    throw new HttpError(403, "This report is outside your city.");
  }
  if (canonical.merged_into_id) throw new HttpError(400, "The selected canonical report is itself merged into another report.");
  const ids = [...new Set(memberReportIds)].filter((id) => id !== canonicalReportId);
  if (!ids.length) throw new HttpError(400, "Select at least one report to merge.");
  const merged = [];
  for (const id of ids) {
    const member = await loadReport(c.env, id, user);
    if (member.city_id !== canonical.city_id) throw new HttpError(400, "Reports must be in the same city.");
    if (member.merged_into_id) continue;
    await mergeIntoCanonical(c.env, canonical.id, member.id, 1, "manual", user);
    merged.push(member.ticket_no);
    await notify(
      c.env,
      member.reporter_id,
      "Report merged",
      `${member.ticket_no} was merged into ${canonical.ticket_no} by an authority. An administrator can reverse this.`,
      "duplicate",
      canonical.id
    );
  }
  await c.env.DB.prepare(
    `UPDATE duplicate_groups SET note = COALESCE(?, note) WHERE canonical_report_id = ? AND status = 'active'`
  ).bind(note || null, canonical.id).run();
  await audit(c.env, user, "ai.merge.manual", "report", canonical.id, { merged }, clientIp(c.req.raw));
  return c.json({ ok: true, merged });
});
ai.post("/merge/:groupId/reverse", async (c) => {
  const user = currentUser(c);
  if (!AUTHORITY.includes(user.role)) throw new HttpError(403, "Only authorities can reverse merges.");
  const group = await c.env.DB.prepare(
    `SELECT g.*, r.city_id, r.ticket_no FROM duplicate_groups g JOIN reports r ON r.id = g.canonical_report_id WHERE g.id = ?`
  ).bind(c.req.param("groupId")).first();
  if (!group) throw new HttpError(404, "Duplicate group not found.");
  if (group.status === "reversed") throw new HttpError(400, "This merge has already been reversed.");
  if (user.role === "admin" && group.city_id !== user.cityId) throw new HttpError(403, "Group is outside your city.");
  const members = await c.env.DB.prepare(
    `SELECT m.report_id, r.ticket_no, r.reporter_id FROM duplicate_group_members m JOIN reports r ON r.id = m.report_id WHERE m.group_id = ?`
  ).bind(group.id).all();
  await c.env.DB.prepare(`UPDATE duplicate_groups SET status = 'reversed', reversed_by = ?, reversed_at = ? WHERE id = ?`).bind(user.id, nowIso(), group.id).run();
  for (const m of members.results) {
    await c.env.DB.prepare(`UPDATE reports SET merged_into_id = NULL, updated_at = ? WHERE id = ? AND merged_into_id = ?`).bind(nowIso(), m.report_id, group.canonical_report_id).run();
    await c.env.DB.prepare(
      `UPDATE reports SET duplicate_count = MAX(0, duplicate_count - 1) WHERE id = ?`
    ).bind(group.canonical_report_id).run();
    await notify(
      c.env,
      m.reporter_id,
      "Merge reversed",
      `${m.ticket_no} is active again; the earlier duplicate merge was reversed by an authority.`,
      "duplicate",
      m.report_id
    );
  }
  await audit(c.env, user, "ai.merge.reverse", "report", group.canonical_report_id, askDetail(group), clientIp(c.req.raw));
  return c.json({ ok: true, released: members.results.length });
});
function askDetail(group) {
  return { groupId: group.id, canonical: group.ticket_no, mode: group.mode };
}
var ai_default = ai;

// worker/routes/media.ts
init_lib();
var media = new Hono3();
var MEDIA_UNAVAILABLE_MESSAGE = "File storage is not configured, so photos, videos and voice notes cannot be uploaded or retrieved. Reports, maps, comments and status updates continue to work.";
function mediaStorageEnabled(env) {
  return Boolean(env.MEDIA);
}
function requireMedia(env) {
  if (!env.MEDIA) throw new HttpError(503, MEDIA_UNAVAILABLE_MESSAGE);
  return env.MEDIA;
}
var LIMITS = {
  photo: { max: 8 * 1024 * 1024, kinds: ["image/jpeg", "image/png", "image/webp", "image/heic", "image/gif"] },
  video: { max: 60 * 1024 * 1024, kinds: ["video/mp4", "video/quicktime", "video/webm", "video/3gpp"] },
  voice: { max: 15 * 1024 * 1024, kinds: ["audio/webm", "audio/mpeg", "audio/mp4", "audio/ogg", "audio/wav", "audio/x-m4a", "audio/aac"] }
};
function extFor(mime) {
  const map = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/heic": "heic",
    "image/gif": "gif",
    "video/mp4": "mp4",
    "video/quicktime": "mov",
    "video/webm": "webm",
    "video/3gpp": "3gp",
    "audio/webm": "weba",
    "audio/mpeg": "mp3",
    "audio/mp4": "m4a",
    "audio/ogg": "ogg",
    "audio/wav": "wav",
    "audio/x-m4a": "m4a",
    "audio/aac": "aac"
  };
  return map[mime] ?? "bin";
}
function kindFor(mime) {
  if (mime.startsWith("image/")) return "photo";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "voice";
  return null;
}
async function storeUpload(env, prefix, file, kind) {
  const rule = LIMITS[kind];
  if (!rule.kinds.includes(file.type)) {
    throw new HttpError(400, `Unsupported ${kind} format (${file.type || "unknown"}). Allowed: ${rule.kinds.join(", ")}`);
  }
  if (file.size <= 0) throw new HttpError(400, "Uploaded file is empty.");
  if (file.size > rule.max) {
    throw new HttpError(413, `${kind} is too large. Maximum ${Math.round(rule.max / (1024 * 1024))} MB.`);
  }
  const key = `${prefix}/${crypto.randomUUID()}.${extFor(file.type)}`;
  const bucket = requireMedia(env);
  try {
    await bucket.put(key, file.stream(), {
      httpMetadata: { contentType: file.type, cacheControl: "private, max-age=0" },
      customMetadata: { originalName: file.name.slice(0, 120), kind }
    });
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(503, MEDIA_UNAVAILABLE_MESSAGE);
  }
  return { key, size: file.size };
}
async function serveObject(env, key, download = false) {
  const bucket = requireMedia(env);
  let obj;
  try {
    obj = await bucket.get(key);
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(503, MEDIA_UNAVAILABLE_MESSAGE);
  }
  if (!obj) throw new HttpError(404, "Media not found.");
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("etag", obj.httpEtag);
  headers.set("cache-control", "private, max-age=60");
  headers.set("x-content-type-options", "nosniff");
  headers.set("content-security-policy", "default-src 'none'; sandbox");
  if (download) headers.set("content-disposition", "attachment");
  return new Response(obj.body, { headers });
}
function canUpload(user, reporterId) {
  return user.id === reporterId || isAuthority(user);
}
function blockedByCity(user, cityId) {
  return Boolean(
    user && isAuthority(user) && user.role !== "super_admin" && user.cityId && user.cityId !== cityId
  );
}
media.post("/report/:id", async (c) => {
  const user = currentUser(c);
  const report = await loadReport(c.env, c.req.param("id"), user);
  if (blockedByCity(user, report.city_id)) throw new HttpError(403, "This report is outside your city.");
  if (!canUpload(user, report.reporter_id)) throw new HttpError(403, "You cannot attach media to this report.");
  requireMedia(c.env);
  const form = await c.req.raw.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Attach a file in the 'file' field.");
  const kind = kindFor(file.type);
  if (!kind) throw new HttpError(400, "Only images, videos and audio recordings are accepted.");
  const stored = await storeUpload(c.env, `reports/${report.id}`, file, kind);
  const id = nid("med");
  await c.env.DB.prepare(
    `INSERT INTO report_media (id, report_id, kind, storage_key, mime_type, size_bytes, caption, uploader_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(id, report.id, kind, stored.key, file.type, stored.size, String(form.get("caption") ?? "") || null, user.id, nowIso()).run();
  await c.env.DB.prepare(`UPDATE reports SET updated_at = ? WHERE id = ?`).bind(nowIso(), report.id).run();
  await audit(c.env, user, "media.upload", "report", report.id, { kind, size: stored.size }, clientIp(c.req.raw));
  return c.json({ media: { id, kind, url: `/api/media/${id}`, sizeBytes: stored.size, mimeType: file.type } }, 201);
});
media.post("/evidence/:id", async (c) => {
  const user = currentUser(c);
  if (!AUTHORITY.includes(user.role)) throw new HttpError(403, "Only authorities can upload resolution evidence.");
  const report = await loadReport(c.env, c.req.param("id"), user);
  if (user.role === "officer") {
    const assigned = await c.env.DB.prepare(
      `SELECT 1 AS ok FROM assignments WHERE report_id = ? AND is_active = 1 AND
        (officer_id = ? OR department_id = ?)`
    ).bind(report.id, user.id, user.departmentId ?? "").first();
    if (!assigned) throw new HttpError(403, "This report is not assigned to you or your department.");
  }
  if (user.role === "admin" && report.city_id !== user.cityId) {
    throw new HttpError(403, "This report is outside your city.");
  }
  requireMedia(c.env);
  const form = await c.req.raw.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Attach a file in the 'file' field.");
  const kind = kindFor(file.type);
  if (!kind || kind === "voice") throw new HttpError(400, "Resolution evidence must be a photo or a video.");
  const stored = await storeUpload(c.env, `evidence/${report.id}`, file, kind);
  const id = nid("evd");
  await c.env.DB.prepare(
    `INSERT INTO resolution_evidence (id, report_id, storage_key, mime_type, kind, note, uploaded_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(id, report.id, stored.key, file.type, kind, String(form.get("note") ?? "").slice(0, 500) || null, user.id, nowIso()).run();
  await notify(
    c.env,
    report.reporter_id,
    "Resolution evidence uploaded",
    `${report.ticket_no}: the department uploaded ${kind} evidence for your report.`,
    "evidence",
    report.id
  );
  await audit(c.env, user, "evidence.upload", "report", report.id, { kind }, clientIp(c.req.raw));
  return c.json({ evidence: { id, kind, url: `/api/media/evidence/${id}` } }, 201);
});
media.get("/evidence/:id", async (c) => {
  const row = await c.env.DB.prepare(
    `SELECT e.storage_key, r.reporter_id, r.is_public, r.city_id FROM resolution_evidence e JOIN reports r ON r.id = e.report_id WHERE e.id = ?`
  ).bind(c.req.param("id")).first();
  if (!row) throw new HttpError(404, "Evidence not found.");
  const user = c.get("user");
  if (user && blockedByCity(user, row.city_id)) throw new HttpError(403, "This evidence is outside your city.");
  const allowed = Boolean(user && (isAuthority(user) || user.id === row.reporter_id));
  if (!(allowed || row.is_public === 1)) {
    throw new HttpError(401, "Sign in to view this evidence.");
  }
  return serveObject(c.env, row.storage_key);
});
media.get("/:id", async (c) => {
  const row = await c.env.DB.prepare(
    `SELECT m.storage_key, r.reporter_id, r.is_public, r.city_id, r.id AS report_id FROM report_media m JOIN reports r ON r.id = m.report_id WHERE m.id = ?`
  ).bind(c.req.param("id")).first();
  if (!row) throw new HttpError(404, "Media not found.");
  const user = c.get("user");
  if (user && blockedByCity(user, row.city_id)) throw new HttpError(403, "This media is outside your city.");
  const allowed = Boolean(user && (isAuthority(user) || user.id === row.reporter_id));
  if (!(allowed || row.is_public === 1)) {
    throw new HttpError(401, "This media belongs to a private report.");
  }
  return serveObject(c.env, row.storage_key);
});
var media_default = media;

// worker/routes/notifications.ts
init_lib();
var notifications = new Hono3();
notifications.get("/", async (c) => {
  const user = currentUser(c);
  const rows = await c.env.DB.prepare(
    `SELECT id, title, body, kind, report_id, is_read, created_at FROM notifications
      WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`
  ).bind(user.id).all();
  const unread = rows.results.filter((r) => r.is_read === 0).length;
  return c.json({
    unread,
    notifications: rows.results.map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body,
      kind: r.kind,
      reportId: r.report_id,
      isRead: Boolean(r.is_read),
      createdAt: r.created_at
    }))
  });
});
notifications.post("/read-all", async (c) => {
  const user = currentUser(c);
  await c.env.DB.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0`).bind(user.id).run();
  return c.json({ ok: true, at: nowIso() });
});
notifications.post("/:id/read", async (c) => {
  const user = currentUser(c);
  await c.env.DB.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`).bind(c.req.param("id"), user.id).run();
  return c.json({ ok: true });
});
var notifications_default = notifications;

// worker/seed.ts
init_lib();
var PUNE = { id: "cty_pune", name: "Pune", state: "Maharashtra", slug: "pune", lat: 18.5204, lng: 73.8567 };
var NAGPUR = { id: "cty_nagpur", name: "Nagpur", state: "Maharashtra", slug: "nagpur", lat: 21.1458, lng: 79.0882 };
var DEPARTMENTS_PUNE = [
  { id: "dep_roads", name: "Roads and Infrastructure", category: "roads_potholes" },
  { id: "dep_sanitation", name: "Sanitation and Waste Management", category: "garbage_waste" },
  { id: "dep_water", name: "Water Supply", category: "water_supply" },
  { id: "dep_drainage", name: "Drainage and Sewerage", category: "drainage_sewage" },
  { id: "dep_lighting", name: "Street Lighting", category: "streetlights" },
  { id: "dep_pollution", name: "Pollution Control", category: "pollution" },
  { id: "dep_general", name: "General Civic Works", category: "other" }
];
var AREAS = [
  { name: "Kothrud", lat: 18.5074, lng: 73.8077 },
  { name: "Shivajinagar", lat: 18.5308, lng: 73.8478 },
  { name: "Deccan Gymkhana", lat: 18.5145, lng: 73.8414 },
  { name: "Hadapsar", lat: 18.5089, lng: 73.926 },
  { name: "Kharadi", lat: 18.5515, lng: 73.94 },
  { name: "Baner", lat: 18.559, lng: 73.7868 },
  { name: "Aundh", lat: 18.559, lng: 73.807 },
  { name: "Viman Nagar", lat: 18.5679, lng: 73.9143 },
  { name: "Kasba Peth", lat: 18.5195, lng: 73.856 },
  { name: "Camp", lat: 18.5167, lng: 73.879 },
  { name: "Pimpri", lat: 18.6298, lng: 73.7997 },
  { name: "Katraj", lat: 18.446, lng: 73.863 },
  { name: "Swargate", lat: 18.501, lng: 73.858 },
  { name: "Magarpatta", lat: 18.515, lng: 73.927 },
  { name: "Hinjewadi", lat: 18.5913, lng: 73.7389 },
  { name: "Koregaon Park", lat: 18.5362, lng: 73.894 },
  { name: "Warje", lat: 18.483, lng: 73.8 },
  { name: "Yerawada", lat: 18.548, lng: 73.88 },
  { name: "Parvati", lat: 18.492, lng: 73.848 },
  { name: "Dhankawadi", lat: 18.465, lng: 73.835 }
];
var TEMPLATES = [
  {
    category: "roads_potholes",
    department: "dep_roads",
    items: [
      {
        title: "Deep pothole damaging vehicles",
        description: "A large pothole has formed in the middle of the carriageway and is filled with rainwater. Two-wheelers are swerving into the next lane to avoid it, which is dangerous during the morning rush. The patch was repaired last monsoon but has opened up again.",
        severity: "high"
      },
      {
        title: "Caved-in road surface near junction",
        description: "The road surface has caved in just before the junction and the edges are jagged. Autorickshaws are stopping abruptly and there is a risk of a two-wheeler falling in after dark.",
        severity: "critical"
      },
      {
        title: "Broken footpath slabs outside school",
        description: "Concrete slabs on the footpath are broken and lifted. Children walking to the school use the road instead because the path is unusable.",
        severity: "medium"
      }
    ]
  },
  {
    category: "garbage_waste",
    department: "dep_sanitation",
    items: [
      {
        title: "Garbage pile not cleared for a week",
        description: "Household waste has been piling up at the corner of the lane for over a week. The collection vehicle has not visited and the smell is making it difficult for residents to keep windows open.",
        severity: "high"
      },
      {
        title: "Overflowing community waste bin",
        description: "The community bin near the market has been overflowing since Sunday. Waste is spilling onto the footpath and stray dogs are scattering it across the road.",
        severity: "medium"
      },
      {
        title: "Illegal dumping on vacant plot",
        description: "Construction debris and household waste are being dumped on an empty plot. The plot has become a dumping ground and is attracting mosquitoes.",
        severity: "medium"
      }
    ]
  },
  {
    category: "drainage_sewage",
    department: "dep_drainage",
    items: [
      {
        title: "Open drain overflowing onto footpath",
        description: "The open drain along the main road is blocked and sewage is overflowing onto the footpath. Pedestrians are forced to walk on the road and the area smells strongly.",
        severity: "critical"
      },
      {
        title: "Sewage entering ground floor homes",
        description: "Sewage water is backing up and entering the ground floor homes in the society after every heavy spell of rain. The manhole cover nearby is broken and waste is spilling out.",
        severity: "critical"
      },
      {
        title: "Blocked storm drain before monsoon",
        description: "The storm water drain is filled with silt and plastic. It is not taking water and the road floods knee deep within ten minutes of rain.",
        severity: "high"
      }
    ]
  },
  {
    category: "water_supply",
    department: "dep_water",
    items: [
      {
        title: "Water pipeline leaking continuously",
        description: "A pipeline is leaking continuously near the bus stop and water has been flowing into the street for two days. A lot of drinking water is being wasted.",
        severity: "high"
      },
      {
        title: "No water supply for three days",
        description: "Our lane has not received water supply for three days while neighbouring lanes get water on schedule. Residents are buying tanker water.",
        severity: "high"
      },
      {
        title: "Contaminated tap water",
        description: "The water supplied in the morning has a brown colour and a strong odour. Two families have reported stomach problems and we have stopped using it for drinking.",
        severity: "critical"
      }
    ]
  },
  {
    category: "streetlights",
    department: "dep_lighting",
    items: [
      {
        title: "Streetlights not working on entire stretch",
        description: "The streetlights on the stretch behind the market have not worked for ten days. The road is completely dark after 7 pm and women returning from the station avoid this route.",
        severity: "high"
      },
      {
        title: "Flickering streetlight outside park",
        description: "The light outside the park entrance flickers all night and goes off for long intervals. The park gate area is dark and unsafe for walkers.",
        severity: "medium"
      },
      {
        title: "Broken light pole leaning over footpath",
        description: "A concrete light pole is cracked at the base and leaning over the footpath. It looks like it could fall in the next strong wind.",
        severity: "critical"
      }
    ]
  },
  {
    category: "pollution",
    department: "dep_pollution",
    items: [
      {
        title: "Garbage burning causing heavy smoke",
        description: "Waste is being burnt in the open every evening behind the shops. The smoke spreads into nearby homes and children are coughing. The burning happens after 8 pm.",
        severity: "high"
      },
      {
        title: "Construction dust without covering",
        description: "A construction site is running without dust screens or water sprinkling. A thick layer of dust settles on parked vehicles and balconies through the day.",
        severity: "medium"
      },
      {
        title: "Factory discharging dark smoke at night",
        description: "A unit in the industrial lane releases dark smoke late at night. Residents wake up with a burning smell and sore throats.",
        severity: "high"
      }
    ]
  },
  {
    category: "public_infrastructure",
    department: "dep_general",
    items: [
      {
        title: "Footpath slabs broken near bus stop",
        description: "Several footpath slabs near the bus stop are broken, leaving a gap where a pedestrian can trip. Elderly commuters are finding it hard to board the bus.",
        severity: "medium"
      },
      {
        title: "Park bench and railing damaged",
        description: "The benches in the neighbourhood park are broken and the railing around the children's play area is bent. Children play close to the road.",
        severity: "medium"
      },
      {
        title: "Missing road sign at junction",
        description: "The one-way sign at the junction is missing after an accident. Vehicles keep entering from the wrong side and there have been two near misses this week.",
        severity: "low"
      }
    ]
  },
  {
    category: "other",
    department: "dep_general",
    items: [
      {
        title: "Public toilet out of order",
        description: "The public toilet near the market has been locked for two weeks. Visitors and vendors have no facility and the area around it is being used in the open.",
        severity: "medium"
      },
      {
        title: "Stray dog menace near market",
        description: "A pack of stray dogs has settled near the vegetable market and has chased morning walkers twice. Animal control has not visited despite complaints.",
        severity: "medium"
      }
    ]
  }
];
var CITIZENS = [
  { id: "usr_demo_citizen", name: "Ishaan Joshi", email: "citizen@citycare.in", phone: "+91 98220 11223" },
  { id: "usr_meera", name: "Meera Iyer", email: "meera@citycare.in", phone: "+91 98220 44556" },
  { id: "usr_arjun", name: "Arjun Nair", email: "arjun@citycare.in", phone: "+91 90280 77889" },
  { id: "usr_fatima", name: "Fatima Shaikh", email: "fatima@citycare.in", phone: "+91 88880 33445" }
];
var SEED_PASSWORD = "CityCare@123";
var seedState = 20261206;
function rand() {
  seedState = (seedState * 1664525 + 1013904223) % 4294967296;
  return seedState / 4294967296;
}
function pick(arr) {
  return arr[Math.floor(rand() * arr.length)];
}
var COMMENTS = [
  "I have seen the same problem while walking past in the morning. Please fix it before the rains.",
  "Confirmed. It has been like this for over a week now.",
  "The situation is worse after the evening rush, please prioritise this.",
  "Thank you for raising this, we face it daily too.",
  "Adding to this \u2014 the same stretch has another spot that needs attention."
];
async function seedDemoData(env) {
  if (env.ENVIRONMENT === "production" && env.ALLOW_DEMO_SEED !== "true") {
    return { seeded: false, reason: "Demo seeding is disabled in production." };
  }
  const existing = await env.DB.prepare(`SELECT COUNT(*) AS n FROM users`).first();
  if (Number(existing?.n ?? 0) > 0) return { seeded: false, reason: "Database already contains users." };
  const now = Date.now();
  const iso = (msAgo) => new Date(now - msAgo).toISOString();
  const statements = [];
  statements.push(
    env.DB.prepare(
      `INSERT INTO cities (id, name, state, slug, center_lat, center_lng, default_zoom, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`
    ).bind(PUNE.id, PUNE.name, PUNE.state, PUNE.slug, PUNE.lat, PUNE.lng, 12, iso(400 * 864e5))
  );
  statements.push(
    env.DB.prepare(
      `INSERT INTO cities (id, name, state, slug, center_lat, center_lng, default_zoom, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`
    ).bind(NAGPUR.id, NAGPUR.name, NAGPUR.state, NAGPUR.slug, NAGPUR.lat, NAGPUR.lng, 12, iso(300 * 864e5))
  );
  for (const d of DEPARTMENTS_PUNE) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO departments (id, city_id, name, category, contact_email, head_name, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
      ).bind(
        d.id,
        PUNE.id,
        d.name,
        d.category,
        `${d.category.replace(/_/g, ".")}@citycare.in`,
        pick(["S. Deshpande", "A. Pawar", "M. Kulkarni", "R. Bhosale"]),
        iso(360 * 864e5)
      )
    );
  }
  for (const d of DEPARTMENTS_PUNE.slice(0, 4)) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO departments (id, city_id, name, category, contact_email, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, 1, ?)`
      ).bind(nid("dep"), NAGPUR.id, d.name, d.category, null, iso(300 * 864e5))
    );
  }
  const users = [
    { id: "usr_super", name: "Aarav Mehta", email: "super@citycare.in", role: "super_admin", cityId: null, departmentId: null, phone: "+91 90000 10001" },
    { id: "usr_admin_pune", name: "Priya Deshmukh", email: "admin@citycare.in", role: "admin", cityId: PUNE.id, departmentId: null, phone: "+91 90000 10002" },
    { id: "usr_officer_roads", name: "Rahul Kulkarni", email: "roads@citycare.in", role: "officer", cityId: PUNE.id, departmentId: "dep_roads", phone: "+91 90000 10003" },
    { id: "usr_officer_water", name: "Sneha Patil", email: "water@citycare.in", role: "officer", cityId: PUNE.id, departmentId: "dep_water", phone: "+91 90000 10004" },
    { id: "usr_officer_sanitation", name: "Nitin Jadhav", email: "sanitation@citycare.in", role: "officer", cityId: PUNE.id, departmentId: "dep_sanitation", phone: "+91 90000 10005" },
    { id: "usr_officer_lighting", name: "Sandeep Patil", email: "lighting@citycare.in", role: "officer", cityId: PUNE.id, departmentId: "dep_lighting", phone: "+91 90000 10007" },
    { id: "usr_officer_drainage", name: "Kavita More", email: "drainage@citycare.in", role: "officer", cityId: PUNE.id, departmentId: "dep_drainage", phone: "+91 90000 10008" },
    { id: "usr_admin_nagpur", name: "Vikram Rao", email: "admin.nagpur@citycare.in", role: "admin", cityId: NAGPUR.id, departmentId: null, phone: "+91 90000 10006" },
    ...CITIZENS.map((c) => ({
      id: c.id,
      name: c.name,
      email: c.email,
      role: "citizen",
      cityId: PUNE.id,
      departmentId: null,
      phone: c.phone
    }))
  ];
  for (const u of users) {
    const salt = newSalt();
    statements.push(
      env.DB.prepare(
        `INSERT INTO users (id, email, phone, full_name, password_hash, password_salt, role, city_id, department_id,
           preferred_language, is_active, created_at, updated_at, last_login_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'en', 1, ?, ?, ?)`
      ).bind(
        u.id,
        u.email,
        u.phone,
        u.name,
        await hashPassword(SEED_PASSWORD, salt),
        salt,
        u.role,
        u.cityId,
        u.departmentId,
        iso(200 * 864e5),
        iso(1 * 864e5),
        iso(2 * 36e5)
      )
    );
  }
  const statusPlan = [
    "resolved",
    "resolved",
    "resolved",
    "resolved",
    "resolved",
    "resolved",
    "resolved",
    "resolved",
    "resolved",
    "resolved",
    "resolved",
    "resolved",
    "resolved",
    "resolved",
    "resolved",
    "resolved",
    "in_progress",
    "in_progress",
    "in_progress",
    "in_progress",
    "in_progress",
    "assigned",
    "assigned",
    "assigned",
    "under_review",
    "under_review",
    "under_review",
    "submitted",
    "submitted",
    "reopened"
  ];
  let seq = 0;
  const year = (/* @__PURE__ */ new Date()).getUTCFullYear();
  const reportIds = [];
  for (let i = 0; i < statusPlan.length; i++) {
    const tpl = TEMPLATES[i % TEMPLATES.length];
    const item = tpl.items[Math.floor(rand() * tpl.items.length)];
    const area = AREAS[Math.floor(rand() * AREAS.length)];
    const lat = area.lat + (rand() - 0.5) * 8e-3;
    const lng = area.lng + (rand() - 0.5) * 8e-3;
    const status = statusPlan[i];
    const reporter = CITIZENS[Math.floor(rand() * CITIZENS.length)];
    const daysAgo = 1 + rand() * 55;
    const createdAt = iso(daysAgo * 864e5);
    const id = nid("rep");
    reportIds.push(id);
    const nearby = Math.floor(rand() * 4);
    const priority = estimatePriority({
      title: item.title,
      description: item.description,
      category: tpl.category,
      severity: item.severity,
      lat,
      lng,
      cityCenter: { lat: PUNE.lat, lng: PUNE.lng },
      votes: 0,
      nearbyReports30d: nearby
    });
    const dept = recommendDepartment(tpl.category, DEPARTMENTS_PUNE.map((d) => ({ id: d.id, name: d.name, category: d.category })));
    const resolvedDays = 1 + rand() * 6;
    const resolvedAt = status === "resolved" ? new Date(new Date(createdAt).getTime() + resolvedDays * 864e5).toISOString() : null;
    seq += 1;
    const ticketNo = `CC-${year}-${String(seq).padStart(6, "0")}`;
    statements.push(
      env.DB.prepare(
        `INSERT INTO reports (id, ticket_no, title, description, category, severity, status, priority_label,
          priority_score, city_id, department_id, reporter_id, address, lat, lng, is_public, is_suspicious,
          merged_into_id, duplicate_count, reopened_count, resolved_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, NULL, 0, ?, ?, ?, ?)`
      ).bind(
        id,
        ticketNo,
        item.title,
        item.description,
        tpl.category,
        item.severity,
        status,
        priority.label,
        priority.score,
        PUNE.id,
        status === "submitted" ? null : dept.departmentId,
        reporter.id,
        `${area.name}, Pune`,
        lat,
        lng,
        status === "reopened" ? 1 : 0,
        resolvedAt,
        createdAt,
        resolvedAt ?? createdAt
      )
    );
    statements.push(
      env.DB.prepare(
        `INSERT INTO locations (id, report_id, lat, lng, accuracy, source, address, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(nid("loc"), id, lat, lng, Math.round(rand() * 25), rand() > 0.4 ? "gps" : "map", `${area.name}, Pune`, createdAt)
    );
    const flow = [{ to: "submitted", note: "Report received by CityCare.", at: createdAt }];
    const base = new Date(createdAt).getTime();
    if (status !== "submitted") {
      flow.push({
        to: "under_review",
        note: "Report reviewed for validity and category.",
        at: new Date(base + 2 * 36e5).toISOString()
      });
    }
    if (["assigned", "in_progress", "resolved", "reopened"].includes(status)) {
      flow.push({
        to: "assigned",
        note: `Assigned to ${DEPARTMENTS_PUNE.find((d) => d.id === dept.departmentId)?.name ?? "department"}.`,
        at: new Date(base + 6 * 36e5).toISOString()
      });
    }
    if (["in_progress", "resolved", "reopened"].includes(status)) {
      flow.push({
        to: "in_progress",
        note: "Field team has started work at the location.",
        at: new Date(base + 26 * 36e5).toISOString()
      });
    }
    if (status === "resolved") {
      flow.push({
        to: "resolved",
        note: "Work completed and verified by the department officer.",
        at: resolvedAt
      });
    }
    if (status === "reopened") {
      flow.push({ to: "in_progress", note: "Field team has started work at the location.", at: new Date(base + 26 * 36e5).toISOString() });
      flow.push({
        to: "resolved",
        note: "Work was marked resolved by the department.",
        at: new Date(base + 48 * 36e5).toISOString()
      });
      flow.push({
        to: "reopened",
        note: "Citizen reported the issue is not actually resolved.",
        at: new Date(base + 60 * 36e5).toISOString()
      });
    }
    let prev = null;
    for (const step of flow) {
      statements.push(
        env.DB.prepare(
          `INSERT INTO report_status_history (id, report_id, from_status, to_status, note, actor_id, actor_role, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          nid("sth"),
          id,
          prev,
          step.to,
          step.note,
          step.to === "submitted" || step.to === "reopened" ? reporter.id : "usr_admin_pune",
          step.to === "reopened" ? "citizen" : "admin",
          step.at
        )
      );
      prev = step.to;
    }
    if (["assigned", "in_progress", "resolved", "reopened"].includes(status) && dept.departmentId) {
      const officer = {
        dep_roads: "usr_officer_roads",
        dep_water: "usr_officer_water",
        dep_sanitation: "usr_officer_sanitation",
        dep_lighting: "usr_officer_lighting",
        dep_drainage: "usr_officer_drainage"
      }[dept.departmentId] ?? "usr_officer_roads";
      statements.push(
        env.DB.prepare(
          `INSERT INTO assignments (id, report_id, department_id, officer_id, assigned_by, note, is_active, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
        ).bind(
          nid("asg"),
          id,
          dept.departmentId,
          officer,
          "usr_admin_pune",
          "Auto-seeded assignment",
          new Date(base + 6 * 36e5).toISOString()
        )
      );
    }
    statements.push(
      env.DB.prepare(
        `INSERT INTO ai_analysis (id, report_id, priority_score, priority_label, factors, department_id,
           department_confidence, summary, duplicate_candidates, transcript, analysis_note, review_state, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, '[]', NULL, ?, ?, ?)`
      ).bind(
        nid("ai"),
        id,
        priority.score,
        priority.label,
        JSON.stringify(priority.factors),
        dept.departmentId,
        dept.confidence,
        summarizeReport({
          title: item.title,
          description: item.description,
          category: tpl.category,
          severity: item.severity,
          address: `${area.name}, Pune`,
          votes: 0
        }),
        "Rule-based assist: priority scoring, department routing, text-similarity duplicate matching. Image recognition and speech-to-text are not configured on this deployment.",
        status === "resolved" ? "approved" : "pending",
        createdAt
      )
    );
    const voteCount = Math.floor(rand() * 8);
    for (let v = 0; v < voteCount; v++) {
      const voter = CITIZENS[(v + i) % CITIZENS.length];
      statements.push(
        env.DB.prepare(`INSERT OR IGNORE INTO votes (id, report_id, user_id, created_at) VALUES (?, ?, ?, ?)`).bind(
          nid("vot"),
          id,
          voter.id,
          new Date(base + (v + 1) * 72e5).toISOString()
        )
      );
    }
    if (rand() > 0.55) {
      const commenter = CITIZENS[(i + 1) % CITIZENS.length];
      statements.push(
        env.DB.prepare(
          `INSERT INTO comments (id, report_id, user_id, body, is_official, is_hidden, created_at)
           VALUES (?, ?, ?, ?, 0, 0, ?)`
        ).bind(nid("cmt"), id, commenter.id, pick(COMMENTS), new Date(base + 12 * 36e5).toISOString())
      );
    }
    if (status !== "submitted" && rand() > 0.6) {
      statements.push(
        env.DB.prepare(
          `INSERT INTO comments (id, report_id, user_id, body, is_official, is_hidden, created_at)
           VALUES (?, ?, ?, ?, 1, 0, ?)`
        ).bind(
          nid("cmt"),
          id,
          "usr_admin_pune",
          "Thank you for reporting. The department has been informed and the issue is being tracked under the city service-level agreement.",
          new Date(base + 8 * 36e5).toISOString()
        )
      );
    }
  }
  statements.push(
    env.DB.prepare(`INSERT INTO counters (name, value) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET value = excluded.value`).bind(
      `report_${year}`,
      seq
    )
  );
  const notifSeed = [
    { user: "usr_demo_citizen", title: "Report received", body: "Your report is in the queue for review by the Pune city team.", kind: "report", read: 0 },
    { user: "usr_demo_citizen", title: "Report resolved", body: "A road repair you follow has been marked resolved with evidence.", kind: "status", read: 0 },
    { user: "usr_officer_roads", title: "New report assigned", body: "A high-priority pothole report has been assigned to your department.", kind: "assignment", read: 0 },
    { user: "usr_admin_pune", title: "SLA reminder", body: "4 reports are nearing their resolution deadline.", kind: "reminder", read: 1 }
  ];
  for (const n of notifSeed) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO notifications (id, user_id, title, body, kind, report_id, is_read, created_at) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`
      ).bind(nid("ntf"), n.user, n.title, n.body, n.kind, n.read, iso(36e5))
    );
  }
  for (let i = 0; i < statements.length; i += 50) {
    await env.DB.batch(statements.slice(i, i + 50));
  }
  return {
    seeded: true,
    counts: { users: users.length, reports: seq, departments: DEPARTMENTS_PUNE.length + 4, cities: 2 }
  };
}

// worker/index.ts
var app = new Hono3();
app.use("*", async (c, next) => {
  await next();
  for (const [key, value] of Object.entries(securityHeaders(c.env))) c.header(key, value);
});
app.use("/api/*", async (c, next) => {
  await next();
  c.header("Cache-Control", "no-store");
});
app.use("/api/*", loadUser);
app.use("/api/*", sameOriginOnly);
app.get("/api/health", (c) => c.json({ ok: true, service: "citycare-api", time: (/* @__PURE__ */ new Date()).toISOString() }));
app.get("/api/config", async (c) => {
  const cities = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM cities`).first();
  const mediaStorage = mediaStorageEnabled(c.env);
  return c.json({
    name: "CityCare",
    tagline: "Together for Better Cities.",
    configuredCities: Number(cities?.n ?? 0),
    uploadLimits: { photoMb: 8, videoMb: 60, voiceMb: 15 },
    mediaStorage,
    mediaNotice: mediaStorage ? null : MEDIA_UNAVAILABLE_MESSAGE
  });
});
app.post("/api/bootstrap", async (c) => {
  if (isProduction(c.env) && c.env.ALLOW_DEMO_SEED !== "true") {
    return c.json({ error: "Not found." }, 404);
  }
  const token = c.req.header("x-seed-token");
  if (!c.env.SEED_TOKEN || token !== c.env.SEED_TOKEN) {
    return c.json({ error: "Bootstrap requires a valid seed token." }, 403);
  }
  const result = await seedDemoData(c.env);
  return c.json(result, result.seeded ? 201 : 200);
});
app.post("/api/maintenance/cleanup", async (c) => {
  const token = c.req.header("x-maintenance-token");
  const tokenOk = Boolean(c.env.MAINTENANCE_TOKEN && token === c.env.MAINTENANCE_TOKEN);
  const sessionOk = c.get("user")?.role === "super_admin";
  if (!tokenOk && !sessionOk) return c.json({ error: "Not authorised." }, 401);
  const result = await purgeExpired(c.env);
  return c.json({ ok: true, ...result });
});
app.route("/api/auth", auth_default);
app.route("/api/reports", reports_default);
app.route("/api/public", public_default);
app.route("/api/authority", authority_default);
app.route("/api/admin", admin_default);
app.route("/api/super", superAdmin);
app.route("/api/ai", ai_default);
app.route("/api/media", media_default);
app.route("/api/notifications", notifications_default);
app.notFound(async (c) => {
  const url = new URL(c.req.url);
  if (url.pathname.startsWith("/api/")) {
    return c.json({ error: `No API route for ${c.req.method} ${url.pathname}` }, 404);
  }
  const assets = c.env.ASSETS;
  if (assets) {
    let res = await assets.fetch(c.req.raw);
    if (res.status === 404 && !url.pathname.includes(".")) {
      const indexUrl = new URL(c.req.url);
      indexUrl.pathname = "/";
      indexUrl.search = "";
      res = await assets.fetch(new Request(indexUrl.toString(), c.req.raw));
    }
    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers: new Headers(res.headers)
    });
  }
  return c.text("CityCare API is running. Start the Vite dev server for the web app.", 200);
});
app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: err.message }, err.status);
  console.error("Unhandled error", err);
  return c.json({ error: "Something went wrong on our side. Please try again." }, 500);
});
var worker_default = {
  fetch: app.fetch,
  /** Cron trigger (see wrangler.toml [triggers]) keeps storage tidy. */
  scheduled: async (_controller, env, _ctx) => {
    const result = await purgeExpired(env);
    console.log("retention.cleanup", JSON.stringify(result));
  }
};

// api/_db.ts
import { tmpdir } from "node:os";
import path from "node:path";

// api/_schema.ts
var SCHEMA_SQL = "PRAGMA foreign_keys = ON;\n\n-- Cities operated on the platform -------------------------------\nCREATE TABLE IF NOT EXISTS cities (\n  id TEXT PRIMARY KEY,\n  name TEXT NOT NULL,\n  state TEXT NOT NULL,\n  slug TEXT NOT NULL UNIQUE,\n  center_lat REAL NOT NULL,\n  center_lng REAL NOT NULL,\n  default_zoom INTEGER NOT NULL DEFAULT 12,\n  is_active INTEGER NOT NULL DEFAULT 1,\n  created_at TEXT NOT NULL\n);\n\n-- Departments inside a city ------------------------------------\nCREATE TABLE IF NOT EXISTS departments (\n  id TEXT PRIMARY KEY,\n  city_id TEXT NOT NULL REFERENCES cities(id) ON DELETE CASCADE,\n  name TEXT NOT NULL,\n  category TEXT NOT NULL,\n  contact_email TEXT,\n  head_name TEXT,\n  is_active INTEGER NOT NULL DEFAULT 1,\n  created_at TEXT NOT NULL\n);\nCREATE INDEX IF NOT EXISTS idx_departments_city ON departments(city_id);\n\n-- Platform users, all four roles --------------------------------\nCREATE TABLE IF NOT EXISTS users (\n  id TEXT PRIMARY KEY,\n  email TEXT NOT NULL UNIQUE,\n  phone TEXT,\n  full_name TEXT NOT NULL,\n  password_hash TEXT NOT NULL,\n  password_salt TEXT NOT NULL,\n  role TEXT NOT NULL CHECK (role IN ('citizen','officer','admin','super_admin')),\n  city_id TEXT REFERENCES cities(id),\n  department_id TEXT REFERENCES departments(id),\n  preferred_language TEXT NOT NULL DEFAULT 'en',\n  is_active INTEGER NOT NULL DEFAULT 1,\n  created_at TEXT NOT NULL,\n  updated_at TEXT NOT NULL,\n  last_login_at TEXT\n);\nCREATE INDEX IF NOT EXISTS idx_users_role ON users(role);\nCREATE INDEX IF NOT EXISTS idx_users_city ON users(city_id);\n\n-- Opaque session tokens (only the hash is stored) ----------------\nCREATE TABLE IF NOT EXISTS sessions (\n  id TEXT PRIMARY KEY,\n  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,\n  token_hash TEXT NOT NULL UNIQUE,\n  user_agent TEXT,\n  created_at TEXT NOT NULL,\n  expires_at TEXT NOT NULL\n);\nCREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);\n\nCREATE TABLE IF NOT EXISTS counters (\n  name TEXT PRIMARY KEY,\n  value INTEGER NOT NULL\n);\n\n-- Reports --------------------------------------------------------\nCREATE TABLE IF NOT EXISTS reports (\n  id TEXT PRIMARY KEY,\n  ticket_no TEXT NOT NULL UNIQUE,\n  title TEXT NOT NULL,\n  description TEXT NOT NULL,\n  category TEXT NOT NULL,\n  severity TEXT NOT NULL CHECK (severity IN ('low','medium','high','critical')),\n  status TEXT NOT NULL CHECK (status IN ('submitted','under_review','assigned','in_progress','resolved','reopened')),\n  priority_label TEXT NOT NULL DEFAULT 'medium',\n  priority_score INTEGER NOT NULL DEFAULT 0,\n  city_id TEXT NOT NULL REFERENCES cities(id),\n  department_id TEXT REFERENCES departments(id),\n  reporter_id TEXT NOT NULL REFERENCES users(id),\n  address TEXT,\n  lat REAL NOT NULL,\n  lng REAL NOT NULL,\n  is_public INTEGER NOT NULL DEFAULT 1,\n  is_suspicious INTEGER NOT NULL DEFAULT 0,\n  suspicious_reason TEXT,\n  merged_into_id TEXT REFERENCES reports(id),\n  duplicate_count INTEGER NOT NULL DEFAULT 0,\n  reopened_count INTEGER NOT NULL DEFAULT 0,\n  resolved_at TEXT,\n  created_at TEXT NOT NULL,\n  updated_at TEXT NOT NULL\n);\nCREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);\nCREATE INDEX IF NOT EXISTS idx_reports_category ON reports(category);\nCREATE INDEX IF NOT EXISTS idx_reports_reporter ON reports(reporter_id);\nCREATE INDEX IF NOT EXISTS idx_reports_city ON reports(city_id);\nCREATE INDEX IF NOT EXISTS idx_reports_bbox ON reports(lat, lng);\n\n-- Precise location payload (GPS / map pin / manual) ---------------\nCREATE TABLE IF NOT EXISTS locations (\n  id TEXT PRIMARY KEY,\n  report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,\n  lat REAL NOT NULL,\n  lng REAL NOT NULL,\n  accuracy REAL,\n  source TEXT NOT NULL CHECK (source IN ('gps','map','manual')),\n  address TEXT,\n  created_at TEXT NOT NULL\n);\nCREATE INDEX IF NOT EXISTS idx_locations_report ON locations(report_id);\n\n-- Media attached to reports ---------------------------------------\nCREATE TABLE IF NOT EXISTS report_media (\n  id TEXT PRIMARY KEY,\n  report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,\n  kind TEXT NOT NULL CHECK (kind IN ('photo','video','voice')),\n  storage_key TEXT NOT NULL,\n  mime_type TEXT NOT NULL,\n  size_bytes INTEGER NOT NULL,\n  caption TEXT,\n  uploader_id TEXT NOT NULL REFERENCES users(id),\n  created_at TEXT NOT NULL\n);\nCREATE INDEX IF NOT EXISTS idx_media_report ON report_media(report_id);\n\n-- Status timeline --------------------------------------------------\nCREATE TABLE IF NOT EXISTS report_status_history (\n  id TEXT PRIMARY KEY,\n  report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,\n  from_status TEXT,\n  to_status TEXT NOT NULL,\n  note TEXT,\n  actor_id TEXT REFERENCES users(id),\n  actor_role TEXT,\n  created_at TEXT NOT NULL\n);\nCREATE INDEX IF NOT EXISTS idx_history_report ON report_status_history(report_id);\n\n-- Assignment history ----------------------------------------------\nCREATE TABLE IF NOT EXISTS assignments (\n  id TEXT PRIMARY KEY,\n  report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,\n  department_id TEXT REFERENCES departments(id),\n  officer_id TEXT REFERENCES users(id),\n  assigned_by TEXT REFERENCES users(id),\n  note TEXT,\n  is_active INTEGER NOT NULL DEFAULT 1,\n  created_at TEXT NOT NULL,\n  closed_at TEXT\n);\nCREATE INDEX IF NOT EXISTS idx_assignments_report ON assignments(report_id);\nCREATE INDEX IF NOT EXISTS idx_assignments_officer ON assignments(officer_id, is_active);\n\n-- Resolution evidence uploaded by authorities ----------------------\nCREATE TABLE IF NOT EXISTS resolution_evidence (\n  id TEXT PRIMARY KEY,\n  report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,\n  storage_key TEXT NOT NULL,\n  mime_type TEXT NOT NULL,\n  kind TEXT NOT NULL DEFAULT 'photo',\n  note TEXT,\n  uploaded_by TEXT NOT NULL REFERENCES users(id),\n  created_at TEXT NOT NULL\n);\nCREATE INDEX IF NOT EXISTS idx_evidence_report ON resolution_evidence(report_id);\n\n-- AI analysis, always reviewable ------------------------------------\nCREATE TABLE IF NOT EXISTS ai_analysis (\n  id TEXT PRIMARY KEY,\n  report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,\n  priority_score INTEGER NOT NULL,\n  priority_label TEXT NOT NULL,\n  factors TEXT NOT NULL,\n  department_id TEXT REFERENCES departments(id),\n  department_confidence REAL NOT NULL DEFAULT 0,\n  summary TEXT,\n  duplicate_candidates TEXT,\n  transcript TEXT,\n  analysis_note TEXT NOT NULL,\n  review_state TEXT NOT NULL DEFAULT 'pending' CHECK (review_state IN ('pending','approved','flagged')),\n  reviewed_by TEXT REFERENCES users(id),\n  reviewed_at TEXT,\n  created_at TEXT NOT NULL\n);\nCREATE INDEX IF NOT EXISTS idx_ai_report ON ai_analysis(report_id);\n\nCREATE TABLE IF NOT EXISTS duplicate_groups (\n  id TEXT PRIMARY KEY,\n  canonical_report_id TEXT NOT NULL REFERENCES reports(id),\n  mode TEXT NOT NULL CHECK (mode IN ('auto','manual')),\n  confidence REAL NOT NULL,\n  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','reversed')),\n  note TEXT,\n  created_by TEXT,\n  created_at TEXT NOT NULL,\n  reversed_by TEXT,\n  reversed_at TEXT\n);\n\nCREATE TABLE IF NOT EXISTS duplicate_group_members (\n  id TEXT PRIMARY KEY,\n  group_id TEXT NOT NULL REFERENCES duplicate_groups(id) ON DELETE CASCADE,\n  report_id TEXT NOT NULL REFERENCES reports(id),\n  similarity REAL NOT NULL\n);\nCREATE INDEX IF NOT EXISTS idx_dup_members_group ON duplicate_group_members(group_id);\n\n-- Citizen engagement -----------------------------------------------\nCREATE TABLE IF NOT EXISTS votes (\n  id TEXT PRIMARY KEY,\n  report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,\n  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,\n  created_at TEXT NOT NULL,\n  UNIQUE (report_id, user_id)\n);\n\nCREATE TABLE IF NOT EXISTS comments (\n  id TEXT PRIMARY KEY,\n  report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,\n  user_id TEXT NOT NULL REFERENCES users(id),\n  body TEXT NOT NULL,\n  is_official INTEGER NOT NULL DEFAULT 0,\n  is_hidden INTEGER NOT NULL DEFAULT 0,\n  moderation_reason TEXT,\n  created_at TEXT NOT NULL\n);\nCREATE INDEX IF NOT EXISTS idx_comments_report ON comments(report_id);\n\nCREATE TABLE IF NOT EXISTS feedback (\n  id TEXT PRIMARY KEY,\n  report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,\n  user_id TEXT NOT NULL REFERENCES users(id),\n  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),\n  comment TEXT,\n  created_at TEXT NOT NULL,\n  UNIQUE (report_id, user_id)\n);\n\nCREATE TABLE IF NOT EXISTS notifications (\n  id TEXT PRIMARY KEY,\n  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,\n  title TEXT NOT NULL,\n  body TEXT NOT NULL,\n  kind TEXT NOT NULL,\n  report_id TEXT,\n  is_read INTEGER NOT NULL DEFAULT 0,\n  created_at TEXT NOT NULL\n);\nCREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);\n\nCREATE TABLE IF NOT EXISTS rate_limits (\n  key TEXT PRIMARY KEY,\n  window_start TEXT NOT NULL,\n  count INTEGER NOT NULL\n);\n\nCREATE TABLE IF NOT EXISTS audit_log (\n  id TEXT PRIMARY KEY,\n  actor_id TEXT,\n  actor_name TEXT,\n  action TEXT NOT NULL,\n  entity_type TEXT NOT NULL,\n  entity_id TEXT,\n  details TEXT,\n  ip TEXT,\n  created_at TEXT NOT NULL\n);\nCREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at);\n\n-- Reliability indexes (mirrors migrations/0002_reliability_indexes.sql) ------\nCREATE INDEX IF NOT EXISTS idx_reports_city_status ON reports(city_id, status);\nCREATE INDEX IF NOT EXISTS idx_reports_city_category ON reports(city_id, category);\nCREATE INDEX IF NOT EXISTS idx_reports_priority ON reports(priority_score DESC, created_at DESC);\nCREATE INDEX IF NOT EXISTS idx_reports_public_feed ON reports(is_public, created_at DESC);\nCREATE INDEX IF NOT EXISTS idx_reports_reporter_created ON reports(reporter_id, created_at DESC);\nCREATE INDEX IF NOT EXISTS idx_reports_merged ON reports(merged_into_id);\nCREATE INDEX IF NOT EXISTS idx_reports_department_status ON reports(department_id, status);\nCREATE INDEX IF NOT EXISTS idx_history_report_created ON report_status_history(report_id, created_at);\nCREATE INDEX IF NOT EXISTS idx_assignments_department ON assignments(department_id, is_active);\nCREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC);\nCREATE INDEX IF NOT EXISTS idx_votes_report ON votes(report_id);\nCREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);\nCREATE INDEX IF NOT EXISTS idx_rate_limits_window ON rate_limits(window_start);\nCREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_log(actor_id, created_at DESC);\n\nCREATE TRIGGER IF NOT EXISTS trg_reports_coordinates\nBEFORE INSERT ON reports\nFOR EACH ROW\nWHEN NEW.lat < -90 OR NEW.lat > 90 OR NEW.lng < -180 OR NEW.lng > 180\nBEGIN\n  SELECT RAISE(ABORT, 'invalid coordinates');\nEND;\n";

// api/_db.ts
function normalizeBind(value) {
  if (value === void 0 || value === null) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" || typeof value === "bigint" || value instanceof Uint8Array) return value;
  return String(value);
}
function createD1Adapter(sqlite) {
  const makePrepared = (sql, args = []) => {
    const runSync = () => {
      const trimmed = sql.trimStart().toUpperCase();
      const stmt = sqlite.prepare(sql);
      if (trimmed.startsWith("SELECT") || trimmed.startsWith("WITH") || trimmed.startsWith("PRAGMA")) {
        const rows = stmt.all(...args).map((r) => ({ ...r }));
        return {
          results: rows,
          success: true,
          meta: {
            duration: 0,
            size_after: 0,
            rows_read: rows.length,
            rows_written: 0,
            last_row_id: 0,
            changed_db: false,
            changes: 0
          }
        };
      }
      const info = stmt.run(...args);
      const changes = Number(info.changes ?? 0);
      return {
        results: [],
        success: true,
        meta: {
          duration: 0,
          size_after: 0,
          rows_read: 0,
          rows_written: changes,
          last_row_id: Number(info.lastInsertRowid ?? 0),
          changed_db: changes > 0,
          changes
        }
      };
    };
    const self = {
      _sql: sql,
      _args: args,
      _runSync: runSync,
      bind(...values) {
        return makePrepared(sql, values.map(normalizeBind));
      },
      async first(colName) {
        const row = sqlite.prepare(sql).get(...args);
        if (!row) return null;
        if (colName !== void 0) return row[colName] ?? null;
        return { ...row };
      },
      async run() {
        return runSync();
      },
      async all() {
        const rows = sqlite.prepare(sql).all(...args).map((r) => ({ ...r }));
        return {
          results: rows,
          success: true,
          meta: {
            duration: 0,
            size_after: 0,
            rows_read: rows.length,
            rows_written: 0,
            last_row_id: 0,
            changed_db: false,
            changes: 0
          }
        };
      },
      async raw() {
        const rows = sqlite.prepare(sql).all(...args);
        return rows.map((r) => Object.values(r));
      }
    };
    return self;
  };
  return {
    prepare(sql) {
      return makePrepared(sql);
    },
    async batch(statements) {
      sqlite.exec("BEGIN IMMEDIATE");
      try {
        const results = statements.map((stmt) => stmt._runSync());
        sqlite.exec("COMMIT");
        return results;
      } catch (err) {
        sqlite.exec("ROLLBACK");
        throw err;
      }
    },
    async exec(query) {
      sqlite.exec(query);
      return { count: 1, duration: 0 };
    },
    async dump() {
      return new ArrayBuffer(0);
    },
    withSession() {
      return this;
    }
  };
}
var cachedEnvPromise = null;
function getServerlessEnv() {
  if (cachedEnvPromise) return cachedEnvPromise;
  cachedEnvPromise = (async () => {
    const sqliteModule = await import("node:sqlite");
    const dbPath = process.env.CITYCARE_SQLITE_PATH || path.join(tmpdir(), "citycare.sqlite");
    const sqlite = new sqliteModule.DatabaseSync(dbPath);
    sqlite.exec("PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    sqlite.exec(SCHEMA_SQL);
    const env = {
      DB: createD1Adapter(sqlite),
      ENVIRONMENT: process.env.ENVIRONMENT ?? (process.env.VERCEL ? "production" : "development"),
      DEMO_MODE: process.env.DEMO_MODE ?? "true",
      ALLOW_DEMO_SEED: process.env.ALLOW_DEMO_SEED ?? "true",
      SEED_TOKEN: process.env.SEED_TOKEN,
      MAINTENANCE_TOKEN: process.env.MAINTENANCE_TOKEN,
      AUDIT_RETENTION_DAYS: process.env.AUDIT_RETENTION_DAYS,
      AI_PROVIDER: process.env.AI_PROVIDER,
      AI_API_KEY: process.env.AI_API_KEY
    };
    if (env.ALLOW_DEMO_SEED !== "false") {
      await seedDemoData(env);
    }
    return env;
  })().catch((err) => {
    cachedEnvPromise = null;
    throw err;
  });
  return cachedEnvPromise;
}

// api/_handler.ts
function normalizeRequest(request) {
  const url = new URL(request.url);
  const route = url.searchParams.get("__route");
  if (!route) return request;
  url.searchParams.delete("__route");
  if (url.pathname === "/api" || url.pathname === "/api/") {
    url.pathname = route.startsWith("/") ? route : `/${route}`;
  }
  const init = {
    method: request.method,
    headers: request.headers
  };
  if (request.method !== "GET" && request.method !== "HEAD" && request.body) {
    init.body = request.body;
    init.duplex = "half";
  }
  return new Request(url.toString(), init);
}
async function handleVercelRequest(request) {
  const env = await getServerlessEnv();
  return app.fetch(normalizeRequest(request), env);
}
export {
  handleVercelRequest
};
