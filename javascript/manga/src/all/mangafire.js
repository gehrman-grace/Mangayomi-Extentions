const mangayomiSources = [
  {
    name: "Manga Fire",
    id: 431927856,
    lang: "en",
    baseUrl: "https://mangafire.to",
    apiUrl: "https://mangafire.to",
    iconUrl:
      "https://raw.githubusercontent.com/gehrman-grace/Mangayomi-Extentions/main/image/Manga/en.mangafire.png",
    typeSource: "single",
    itemType: 0,
    version: "1.2.1",
    dateFormat: "",
    dateFormatLocale: "",
    isManga: true,
    isNsfw: false,
    hasCloudflare: false,
    isFullData: false,
    appMinVerReq: "0.5.0",
    additionalParams: "",
    sourceCodeLanguage: 1,
    notes: "",
    pkgPath: "manga/src/all/mangafire.js",
  },
];

// The site moved its API to /api/v2. Every request needs a short-lived `vrf`
// token (HMAC-SHA256) and every JSON reply comes back encrypted (AES-256-GCM
// over raw deflate). The signing and encryption keys are inside the site's
// polyfill module, so one headless WebView run reads them. Everything else
// (signing, AES-GCM decryption, raw inflate) runs here in plain JavaScript.
var MF_SHARED_KEYS = null;

class DefaultExtension extends MProvider {
  get siteBase() {
    return String(this.source.baseUrl).replace(/\/+$/, "");
  }

  get lang() {
    return (this.source.lang || "en").replace("es-419", "es-la").replace("pt-BR", "pt-br");
  }

  get headers() {
    return {
      Accept: "application/json",
      Referer: this.siteBase + "/browse",
    };
  }

  // ---- key loading ---------------------------------------------------------

  async _findPolyfillUrl() {
    const res = await new Client().get(this.siteBase + "/", {
      Accept: "text/html,application/xhtml+xml",
    });
    const html = String((res && res.body) || "");
    const match =
      html.match(/https?:\/\/[^"'\s<>]*polyfill-[^"'\s<>]*\.js/) ||
      html.match(/[^"'\s<>]*polyfill-[^"'\s<>]*\.js/);
    if (!match) {
      throw new Error("MangaFire: could not find the site script.");
    }
    let url = match[0];
    if (url.indexOf("//") === 0) {
      url = "https:" + url;
    } else if (url.indexOf("http://") !== 0 && url.indexOf("https://") !== 0) {
      if (url.charAt(0) !== "/") url = "/" + url;
      url = this.siteBase + url;
    }
    return url;
  }

  async _readKeysViaWebView() {
    const polyUrl = await this._findPolyfillUrl();
    const origin = this.siteBase;
    const script = `(async () => {
      try {
        const keys = {};
        function hexOf(k) {
          try {
            var u;
            if (k instanceof ArrayBuffer) u = new Uint8Array(k);
            else if (ArrayBuffer.isView(k)) u = new Uint8Array(k.buffer, k.byteOffset, k.byteLength);
            else return "";
            var s = "";
            for (var i = 0; i < u.length; i++) s += ("0" + u[i].toString(16)).slice(-2);
            return s;
          } catch (e) { return ""; }
        }
        const proto = globalThis.SubtleCrypto && SubtleCrypto.prototype;
        if (!proto) throw new Error("WebCrypto is not available");
        const orig = proto.importKey;
        proto.importKey = function (format, key, algorithm) {
          try {
            var name = algorithm && (algorithm.name || algorithm);
            keys[name] = hexOf(key);
          } catch (e) {}
          return orig.apply(this, arguments);
        };
        const site = await import(${JSON.stringify(polyUrl)});
        const sign = Object.values(site).find(function (v) {
          return typeof v === "function" && v.length === 2;
        });
        if (!sign) throw new Error("MangaFire signer was not found");
        const res = await sign({ url: ${JSON.stringify(origin)} + "/api/v2/me" }, function (c) { return c.url; });
        const vrf = new URL(res.url).searchParams.get("vrf") || "";
        const prefix = vrf.split(".")[0];
        if (!prefix || !keys.HMAC || !keys["AES-GCM"]) {
          throw new Error("MangaFire keys were not captured");
        }
        window.flutter_inappwebview.callHandler(
          "setResponse",
          JSON.stringify({ prefix: prefix, sign: keys.HMAC, data: keys["AES-GCM"] }),
        );
      } catch (e) {
        try {
          window.flutter_inappwebview.callHandler("setResponse", "ERR:" + ((e && e.message) || e));
        } catch (_) {}
      }
    })()`;
    const out = await evaluateJavascriptViaWebview(
      this.siteBase + "/robots.txt",
      {},
      [script],
      45,
    );
    const text = String(out || "").trim();
    if (!text) {
      throw new Error("MangaFire: the WebView did not answer. Check your connection and retry.");
    }
    if (text.indexOf("ERR:") === 0) throw new Error("MangaFire: " + text.slice(4));
    const parsed = JSON.parse(text);
    if (!parsed || !parsed.prefix || !parsed.sign || !parsed.data) {
      throw new Error("MangaFire: WebView returned incomplete keys.");
    }
    return parsed;
  }

  async _ensureKeys() {
    if (this._keys) return this._keys;
    if (MF_SHARED_KEYS) {
      this._keys = MF_SHARED_KEYS;
      return this._keys;
    }
    this._keys = await this._readKeysViaWebView();
    MF_SHARED_KEYS = this._keys;
    return this._keys;
  }

  // ---- request signing -----------------------------------------------------

  _bytesOf(str) {
    const out = [];
    for (let i = 0; i < str.length; i++) out.push(str.charCodeAt(i) & 0xff);
    return out;
  }

  _hexToBytes(hex) {
    const out = [];
    const s = String(hex || "");
    for (let i = 0; i + 1 < s.length; i += 2) out.push(parseInt(s.slice(i, i + 2), 16));
    return out;
  }

  _b36(n) {
    const digits = "0123456789abcdefghijklmnopqrstuvwxyz";
    let out = "";
    while (n > 0) {
      out = digits.charAt(n % 36) + out;
      n = Math.floor(n / 36);
    }
    return out || "0";
  }

  _b64url(bytes) {
    const t = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let out = "";
    let i = 0;
    while (i < bytes.length) {
      const a = bytes[i++];
      out += t.charAt(a >> 2);
      if (i === bytes.length) {
        out += t.charAt((a & 3) << 4);
        break;
      }
      const b = bytes[i++];
      out += t.charAt(((a & 3) << 4) | (b >> 4));
      if (i === bytes.length) {
        out += t.charAt((b & 15) << 2);
        break;
      }
      const c = bytes[i++];
      out += t.charAt(((b & 15) << 2) | (c >> 6));
      out += t.charAt(c & 63);
    }
    return out;
  }

  _vrfFor(path, query) {
    const period = this._b36(Math.floor(Date.now() / 1000 / 600));
    const target = path + (query ? "?" + query : "");
    const mac = this._hmacSha256(
      this._hexToBytes(this._keys.sign),
      this._bytesOf(period + "\n" + target),
    );
    return this._keys.prefix + "." + period + "." + this._b64url(mac).slice(0, 16);
  }

  async _signedRequest(path, query) {
    const vrf = this._vrfFor(path, query);
    const url =
      this.siteBase + path + (query ? "?" + query + "&" : "?") + "vrf=" + encodeURIComponent(vrf);
    return await new Client().get(url, this.headers);
  }

  async apiGet(path, params) {
    await this._ensureKeys();
    const query = (params || [])
      .map((pair) => encodeURIComponent(pair[0]) + "=" + encodeURIComponent(pair[1]))
      .join("&");
    let res = await this._signedRequest(path, query);
    if (res.statusCode === 403) {
      const body = String(res.body || "");
      if (body.indexOf("key_retired") >= 0 || body.indexOf("invalid_token") >= 0) {
        this._keys = null;
        MF_SHARED_KEYS = null;
        await this._ensureKeys();
        res = await this._signedRequest(path, query);
      }
    }
    if (res.statusCode === 403) {
      const body = String(res.body || "");
      if (body.indexOf("captcha_required") >= 0) {
        throw new Error(
          "MangaFire is asking for a captcha. Open this source in the app's WebView, solve it, then retry.",
        );
      }
      throw new Error("MangaFire refused the request (403): " + body.slice(0, 160));
    }
    if (res.statusCode !== 200) {
      throw new Error(
        "MangaFire API " + res.statusCode + " for " + path + ": " + String(res.body || "").slice(0, 160),
      );
    }
    let enc = "";
    const headers = res.headers || {};
    for (const k in headers) {
      if (String(k).toLowerCase() === "x-enc") enc = String(headers[k]);
    }
    if (enc === "1") {
      const plain = this._aesGcmDecrypt(this._bytesOf(res.body || ""), this._hexToBytes(this._keys.data));
      const jsonText = this._utf8Decode(this._inflateRaw(plain));
      return JSON.parse(jsonText);
    }
    return JSON.parse(res.body);
  }

  // ---- crypto primitives (QuickJS has no WebCrypto) -------------------------

  _sha256(bytes) {
    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4,
      0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe,
      0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f,
      0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
      0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc,
      0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
      0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116,
      0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
      0xc67178f2,
    ];
    const H = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab,
      0x5be0cd19,
    ];
    const msg = bytes.slice();
    const bitLen = msg.length * 8;
    msg.push(0x80);
    while (msg.length % 64 !== 56) msg.push(0);
    msg.push(0, 0, 0, 0);
    msg.push((bitLen >>> 24) & 255, (bitLen >>> 16) & 255, (bitLen >>> 8) & 255, bitLen & 255);
    const rotr = (x, n) => ((x >>> n) | (x << (32 - n))) >>> 0;
    const w = new Array(64);
    for (let off = 0; off < msg.length; off += 64) {
      for (let t = 0; t < 16; t++) {
        w[t] =
          ((msg[off + t * 4] << 24) |
            (msg[off + t * 4 + 1] << 16) |
            (msg[off + t * 4 + 2] << 8) |
            msg[off + t * 4 + 3]) >>>
          0;
      }
      for (let t = 16; t < 64; t++) {
        const s0 = (rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3)) >>> 0;
        const s1 = (rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10)) >>> 0;
        w[t] = (((w[t - 16] + s0) >>> 0) + ((w[t - 7] + s1) >>> 0)) >>> 0;
      }
      let a = H[0],
        b = H[1],
        c = H[2],
        d = H[3],
        e = H[4],
        f = H[5],
        g = H[6],
        h = H[7];
      for (let t = 0; t < 64; t++) {
        const S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
        const ch = ((e & f) ^ (~e & g)) >>> 0;
        const temp1 = ((((h + S1) >>> 0) + ch) >>> 0) + ((K[t] + w[t]) >>> 0) >>> 0;
        const S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
        const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
        const temp2 = (S0 + maj) >>> 0;
        h = g;
        g = f;
        f = e;
        e = (d + temp1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0;
      H[1] = (H[1] + b) >>> 0;
      H[2] = (H[2] + c) >>> 0;
      H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0;
      H[5] = (H[5] + f) >>> 0;
      H[6] = (H[6] + g) >>> 0;
      H[7] = (H[7] + h) >>> 0;
    }
    const out = [];
    for (let i = 0; i < 8; i++) {
      out.push((H[i] >>> 24) & 255, (H[i] >>> 16) & 255, (H[i] >>> 8) & 255, H[i] & 255);
    }
    return out;
  }

  _hmacSha256(keyBytes, msgBytes) {
    let key = keyBytes.slice();
    if (key.length > 64) key = this._sha256(key);
    while (key.length < 64) key.push(0);
    const ipad = [];
    const opad = [];
    for (let i = 0; i < 64; i++) {
      ipad.push(key[i] ^ 0x36);
      opad.push(key[i] ^ 0x5c);
    }
    return this._sha256(opad.concat(this._sha256(ipad.concat(msgBytes))));
  }

  _aesSbox() {
    if (this._sboxCache) return this._sboxCache;
    const sbox = new Array(256);
    let p = 1;
    let q = 1;
    do {
      p = (p ^ (p << 1) ^ (p & 0x80 ? 0x1b : 0)) & 255;
      q ^= q << 1;
      q ^= q << 2;
      q ^= q << 4;
      q &= 255;
      if (q & 0x80) q ^= 9;
      const x =
        (q ^
          ((q << 1) | (q >>> 7)) ^
          ((q << 2) | (q >>> 6)) ^
          ((q << 3) | (q >>> 5)) ^
          ((q << 4) | (q >>> 4))) &
        255;
      sbox[p] = x ^ 0x63;
    } while (p !== 1);
    sbox[0] = 0x63;
    this._sboxCache = sbox;
    return sbox;
  }

  _gmul(a, b) {
    let r = 0;
    for (let i = 0; i < 8; i++) {
      if (b & 1) r ^= a;
      const hi = a & 0x80;
      a = (a << 1) & 255;
      if (hi) a ^= 0x1b;
      b >>= 1;
    }
    return r & 255;
  }

  _expandKey(key) {
    const sbox = this._aesSbox();
    const nk = key.length / 4;
    const rounds = nk + 6;
    const rcon = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36, 0x6c, 0xd8, 0xab, 0x4d, 0x9a];
    const w = [];
    for (let i = 0; i < nk; i++) w.push([key[4 * i], key[4 * i + 1], key[4 * i + 2], key[4 * i + 3]]);
    for (let i = nk; i < 4 * (rounds + 1); i++) {
      let t = w[i - 1].slice();
      if (i % nk === 0) {
        t.push(t.shift());
        t = t.map((b) => sbox[b]);
        t[0] ^= rcon[i / nk - 1];
      } else if (nk > 6 && i % nk === 4) {
        t = t.map((b) => sbox[b]);
      }
      const prev = w[i - nk];
      w.push(t.map((b, j) => b ^ prev[j]));
    }
    return { w: w, rounds: rounds };
  }

  _encryptBlock(block, sched) {
    const sbox = this._aesSbox();
    const w = sched.w;
    const s = block.slice();
    const addRound = (round) => {
      for (let c = 0; c < 4; c++) {
        for (let r = 0; r < 4; r++) s[c * 4 + r] ^= w[round * 4 + c][r];
      }
    };
    addRound(0);
    for (let round = 1; round <= sched.rounds; round++) {
      for (let i = 0; i < 16; i++) s[i] = sbox[s[i]];
      for (let r = 1; r < 4; r++) {
        const row = [s[r], s[4 + r], s[8 + r], s[12 + r]];
        for (let c = 0; c < 4; c++) s[c * 4 + r] = row[(c + r) % 4];
      }
      if (round !== sched.rounds) {
        for (let c = 0; c < 4; c++) {
          const a0 = s[c * 4],
            a1 = s[c * 4 + 1],
            a2 = s[c * 4 + 2],
            a3 = s[c * 4 + 3];
          s[c * 4] = (this._gmul(a0, 2) ^ this._gmul(a1, 3) ^ a2 ^ a3) & 255;
          s[c * 4 + 1] = (a0 ^ this._gmul(a1, 2) ^ this._gmul(a2, 3) ^ a3) & 255;
          s[c * 4 + 2] = (a0 ^ a1 ^ this._gmul(a2, 2) ^ this._gmul(a3, 3)) & 255;
          s[c * 4 + 3] = (this._gmul(a0, 3) ^ a1 ^ a2 ^ this._gmul(a3, 2)) & 255;
        }
      }
      addRound(round);
    }
    return s;
  }

  // 12-byte IV, ciphertext, 16-byte tag at the end. Only the keystream is
  // needed to decrypt, so the tag is skipped.
  _aesGcmDecrypt(data, key) {
    if (data.length < 28) throw new Error("MangaFire: encrypted reply is too short.");
    const iv = data.slice(0, 12);
    const ct = data.slice(12, data.length - 16);
    const sched = this._expandKey(key);
    const out = [];
    for (let off = 0; off < ct.length; off += 16) {
      const ctr = iv.concat([0, 0, 0, 0]);
      const n = Math.floor(off / 16) + 2;
      ctr[12] = (n >>> 24) & 255;
      ctr[13] = (n >>> 16) & 255;
      ctr[14] = (n >>> 8) & 255;
      ctr[15] = n & 255;
      const ks = this._encryptBlock(ctr, sched);
      for (let i = 0; i < 16 && off + i < ct.length; i++) out.push(ct[off + i] ^ ks[i]);
    }
    return out;
  }

  _inflateRaw(data) {
    let pos = 0;
    let bitbuf = 0;
    let bitcnt = 0;
    const bits = (n) => {
      while (bitcnt < n) {
        bitbuf |= (data[pos++] || 0) << bitcnt;
        bitcnt += 8;
      }
      const v = bitbuf & ((1 << n) - 1);
      bitbuf >>>= n;
      bitcnt -= n;
      return v;
    };
    const buildHuff = (lengths) => {
      let max = 0;
      for (let i = 0; i < lengths.length; i++) if (lengths[i] > max) max = lengths[i];
      const blCount = new Array(max + 1).fill(0);
      for (let i = 0; i < lengths.length; i++) if (lengths[i]) blCount[lengths[i]]++;
      const nextCode = new Array(max + 1).fill(0);
      let code = 0;
      for (let b = 1; b <= max; b++) {
        code = (code + blCount[b - 1]) << 1;
        nextCode[b] = code;
      }
      const map = {};
      for (let i = 0; i < lengths.length; i++) {
        const len = lengths[i];
        if (len) {
          map[len + ":" + nextCode[len]] = i;
          nextCode[len]++;
        }
      }
      return { map: map, max: max };
    };
    const decodeSym = (h) => {
      let code = 0;
      for (let len = 1; len <= h.max; len++) {
        code = (code << 1) | bits(1);
        const s = h.map[len + ":" + code];
        if (s !== undefined) return s;
      }
      throw new Error("MangaFire: bad compressed data.");
    };
    const out = [];
    let fixedLit = null;
    let fixedDist = null;
    const fixed = () => {
      if (!fixedLit) {
        const l = new Array(288);
        let i = 0;
        for (; i < 144; i++) l[i] = 8;
        for (; i < 256; i++) l[i] = 9;
        for (; i < 280; i++) l[i] = 7;
        for (; i < 288; i++) l[i] = 8;
        fixedLit = buildHuff(l);
        const d = new Array(32).fill(5);
        fixedDist = buildHuff(d);
      }
      return { lit: fixedLit, dist: fixedDist };
    };
    const LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
    const LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
    const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
    const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
    let last = 0;
    do {
      last = bits(1);
      const type = bits(2);
      if (type === 0) {
        bitbuf = 0;
        bitcnt = 0;
        const len = data[pos] | (data[pos + 1] << 8);
        pos += 4;
        for (let i = 0; i < len; i++) out.push(data[pos++]);
      } else {
        let huff;
        if (type === 1) {
          huff = fixed();
        } else if (type === 2) {
          const hlit = bits(5) + 257;
          const hdist = bits(5) + 1;
          const hclen = bits(4) + 4;
          const order = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
          const cl = new Array(19).fill(0);
          for (let i = 0; i < hclen; i++) cl[order[i]] = bits(3);
          const clh = buildHuff(cl);
          const lens = [];
          while (lens.length < hlit + hdist) {
            const sym = decodeSym(clh);
            if (sym < 16) lens.push(sym);
            else if (sym === 16) {
              const rep = bits(2) + 3;
              const prev = lens[lens.length - 1];
              for (let j = 0; j < rep; j++) lens.push(prev);
            } else if (sym === 17) {
              const rep = bits(3) + 3;
              for (let j = 0; j < rep; j++) lens.push(0);
            } else {
              const rep = bits(7) + 11;
              for (let j = 0; j < rep; j++) lens.push(0);
            }
          }
          huff = { lit: buildHuff(lens.slice(0, hlit)), dist: buildHuff(lens.slice(hlit)) };
        } else {
          throw new Error("MangaFire: bad compressed block.");
        }
        while (true) {
          const s = decodeSym(huff.lit);
          if (s < 256) out.push(s);
          else if (s === 256) break;
          else {
            const li = s - 257;
            const length = LEN_BASE[li] + bits(LEN_EXTRA[li]);
            const ds = decodeSym(huff.dist);
            const dist = DIST_BASE[ds] + bits(DIST_EXTRA[ds]);
            for (let i = 0; i < length; i++) out.push(out[out.length - dist]);
          }
        }
      }
    } while (!last);
    return out;
  }

  _utf8Decode(bytes) {
    let out = "";
    let i = 0;
    while (i < bytes.length) {
      const c = bytes[i++];
      if (c < 128) out += String.fromCharCode(c);
      else if (c < 224) out += String.fromCharCode(((c & 31) << 6) | (bytes[i++] & 63));
      else if (c < 240) {
        const c2 = bytes[i++];
        const c3 = bytes[i++];
        out += String.fromCharCode(((c & 15) << 12) | ((c2 & 63) << 6) | (c3 & 63));
      } else {
        const c2 = bytes[i++];
        const c3 = bytes[i++];
        const c4 = bytes[i++];
        let cp = ((c & 7) << 18) | ((c2 & 63) << 12) | ((c3 & 63) << 6) | (c4 & 63);
        cp -= 0x10000;
        out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 1023));
      }
    }
    return out;
  }

  // ---- API helpers ---------------------------------------------------------

  statusCode(status) {
    switch (String(status || "").toLowerCase()) {
      case "releasing":
        return 0;
      case "finished":
      case "completed":
        return 1;
      case "on_hiatus":
        return 2;
      case "discontinued":
        return 3;
      case "not_yet_released":
        return 4;
      default:
        return 5;
    }
  }

  async listPage(params) {
    const json = await this.apiGet("/api/v2/titles", params);
    const items = json.data || [];
    const meta = json.meta || {};
    return {
      list: items.map((item) => ({
        name: item.title || "",
        imageUrl:
          (item.poster && (item.poster.medium || item.poster.large || item.poster.small)) || "",
        link: this.siteBase + (item.url || "/title/" + item.id),
      })),
      hasNextPage: meta.has_more === true || meta.hasNext === true,
    };
  }

  langParam(extra) {
    return [["languages[]", this.lang]].concat(extra || []);
  }

  async getPopular(page) {
    return this.listPage(
      this.langParam([
        ["types[]", "manhwa"],
        ["genres_in[]", "1"],
        ["genres_in[]", "78"],
        ["genres_ex[]", "4"],
        ["genres_ex[]", "7"],
        ["genres_ex[]", "9"],
        ["genres_ex[]", "268930"],
        ["order[views_7d]", "desc"],
        ["page", String(page)],
        ["limit", "30"],
      ]),
    );
  }

  async getLatestUpdates(page) {
    return this.listPage(
      this.langParam([
        ["order[chapter_updated_at]", "desc"],
        ["page", String(page)],
        ["limit", "30"],
      ]),
    );
  }

  async search(query, page, filters) {
    const params = [];
    const selected = filters || [];
    const byName = (name) => selected.find((f) => f && f.name === name);
    const readNumber = (value) => {
      const n = parseInt(String(value || "").trim(), 10);
      return Number.isFinite(n) && n > 0 ? n : null;
    };
    const picked = (name) => {
      const filter = byName(name);
      if (!filter || !Array.isArray(filter.values)) return null;
      const chosen = filter.values[filter.state];
      return chosen && chosen.value != null ? chosen.value : null;
    };
    const field = (name) => readNumber((byName(name) || {}).state);

    const authorEntry = byName("Author");
    const author = String((authorEntry && authorEntry.state) || "").trim();
    let keyword = query || "";
    if (author) {
      if (/^\d+$/.test(author)) params.push(["authors[]", author]);
      else if (!keyword) keyword = author;
    }
    if (keyword) params.push(["keyword", keyword]);

    const type = picked("Type");
    if (type) params.push(["types[]", type]);

    const ratingFilter = byName("Content rating");
    if (ratingFilter && Array.isArray(ratingFilter.values)) {
      const chosen = ratingFilter.values[ratingFilter.state];
      if (chosen && chosen.value) params.push(["content_ratings[]", chosen.value]);
    }

    const genre = picked("Genre");
    if (genre) params.push(["genres_in[]", genre]);

    const status = picked("Status");
    if (status) params.push(["statuses[]", status]);

    const yearFrom = field("Release year from");
    const yearTo = field("Release year to");
    if (yearFrom) params.push(["year_from", String(yearFrom)]);
    if (yearTo) params.push(["year_to", String(yearTo)]);

    const chapterMin = field("Min chapters");
    const chapterMax = field("Max chapters");
    if (chapterMin) params.push(["min_chap", String(chapterMin)]);
    if (chapterMax) {
      if (!chapterMin) params.push(["min_chap", "1"]);
      params.push(["max_chap", String(chapterMax)]);
    }

    const sortFilter = byName("Sort");
    if (sortFilter && Array.isArray(sortFilter.values)) {
      const sort = sortFilter.values[sortFilter.state];
      if (sort && sort.value) {
        const parts = String(sort.value).split(":");
        params.push(["order[" + parts[0] + "]", parts[1]]);
      }
    }

    return this.listPage(this.langParam(params.concat([["page", String(page)], ["limit", "30"]])));
  }

  hidFromUrl(url) {
    const path = String(url || "")
      .replace(this.siteBase, "")
      .split("?")[0]
      .replace(/\/+$/, "");
    const last = path.split("/").filter(Boolean).pop() || "";
    if (last.indexOf(".") >= 0) return last.split(".").pop();
    return last.split("-")[0];
  }

  slugFromUrl(url) {
    const path = String(url || "")
      .replace(this.siteBase, "")
      .split("?")[0]
      .replace(/\/+$/, "");
    const last = path.split("/").filter(Boolean).pop() || "";
    if (last.indexOf(".") >= 0) return last.split(".")[0];
    const i = last.indexOf("-");
    return i >= 0 ? last.slice(i + 1) : "";
  }

  async getDetail(url) {
    const hid = this.hidFromUrl(url);
    if (!hid) throw new Error("Could not read a MangaFire id from " + url);

    let json;
    try {
      json = await this.apiGet("/api/v2/titles/" + encodeURIComponent(hid));
    } catch (e) {
      const slug = this.slugFromUrl(url);
      if (!slug) throw e;
      const found = await this.apiGet(
        "/api/v2/titles",
        this.langParam([
          ["keyword", slug],
          ["page", "1"],
          ["limit", "10"],
        ]),
      );
      const list = (found && found.data) || [];
      const match = list.find((x) => x.slug === slug) || list[0];
      if (!match) throw e;
      json = await this.apiGet("/api/v2/titles/" + encodeURIComponent(match.id));
    }
    const data = json.data || json;

    const synopsisDoc = new Document(String(data.synopsis_html || "").replace(/<br\s*\/?>/gi, "\n"));
    let description = synopsisDoc.text;
    const links = synopsisDoc.select("a");
    if (links.length) {
      const extra = [];
      for (const link of links) {
        const label = link.text;
        const href = link.getHref;
        if (label && href && description.indexOf(label) < 0) extra.push(label + " - " + href);
      }
      if (extra.length) description += "\n\n" + extra.join("\n");
    }
    if (Array.isArray(data.links) && data.links.length) {
      const extra = [];
      for (const link of data.links) {
        if (link && link.url) extra.push((link.name || link.site || "Link") + " - " + link.url);
      }
      if (extra.length && description.indexOf(extra[0]) < 0) description += "\n\n" + extra.join("\n");
    }

    // The API lists both the official release and the scanlation for each
    // chapter number. Keep one per number: prefer the non-official entry.
    const chapterByNumber = new Map();
    let page = 1;
    let lastPage = 1;
    do {
      const chunk = await this.apiGet(
        "/api/v2/titles/" + encodeURIComponent(hid) + "/chapters",
        [
          ["language", this.lang],
          ["order", "desc"],
          ["page", String(page)],
          ["limit", "200"],
          ["with_total", "1"],
        ],
      );
      const rows = chunk.data || [];
      for (const row of rows) {
        const isOfficial = row.type === "official";
        const key =
          row.number != null && row.number !== "" ? "n:" + row.number : "id:" + row.id;
        const existing = chapterByNumber.get(key);
        if (existing && (!existing.isOfficial || isOfficial)) continue;
        const id = String(row.id);
        const number = row.number != null ? "Ch. " + row.number : "Chapter";
        const name = row.name ? number + ": " + String(row.name).trim() : number;
        const chapter = {
          name: name,
          url: id,
          dateUpload: row.created_at ? String(row.created_at * 1000) : null,
        };
        if (isOfficial) chapter.scanlator = "Official";
        chapterByNumber.set(key, { chapter: chapter, isOfficial: isOfficial });
      }
      const meta = chunk.meta || {};
      lastPage = Number(meta.last_page) || 1;
      page++;
    } while (page <= lastPage && page <= 50);
    const chapters = Array.from(chapterByNumber.values()).map((entry) => entry.chapter);

    const genre = [];
    if (data.type) genre.push(String(data.type).replace(/^./, (c) => c.toUpperCase()));
    for (const group of [data.genres, data.demographics, data.themes]) {
      for (const g of group || []) if (g && g.name) genre.push(g.name);
    }

    return {
      name: data.title || "",
      link: this.siteBase + (data.url || "/title/" + hid),
      imageUrl:
        (data.poster && (data.poster.large || data.poster.medium || data.poster.small)) || "",
      description: description,
      author: (data.authors || []).map((a) => a.name).filter(Boolean).join(", "),
      artist: (data.artists || []).map((a) => a.name).filter(Boolean).join(", "),
      status: this.statusCode(data.status),
      genre: genre,
      chapters: chapters,
    };
  }

  async getPageList(chapterId) {
    let id = String(chapterId || "").trim();
    if (id.indexOf("/") >= 0) id = id.split("/").filter(Boolean).pop() || "";
    if (id.indexOf("-") >= 0) id = id.split("-")[0];
    if (/^\d+$/.test(id)) {
      throw new Error("MangaFire chapter ids changed. Refresh the manga to load chapters again.");
    }
    let json;
    try {
      json = await this.apiGet("/api/v2/chapters/" + encodeURIComponent(id));
    } catch (e) {
      throw new Error(
        "MangaFire could not load this chapter. Refresh the manga and try again. (" + e.message + ")",
      );
    }
    const data = json.data || {};
    const pages = (data.pages && (data.pages.items || data.pages)) || [];
    if (!pages.length) throw new Error("MangaFire returned no pages for this chapter.");
    const headers = { Referer: this.siteBase + "/" };
    return pages.map((p) => ({
      url: typeof p === "string" ? p : p.url,
      headers: headers,
    }));
  }

  getFilterList() {
    const option = (name, value) => ({ type_name: "SelectOption", name: name, value: value });
    const input = (name) => ({ type_name: "TextFilter", name: name, state: "" });
    const select = (name, rows, state) => ({
      type_name: "SelectFilter",
      name: name,
      state: state || 0,
      values: [option("Any", "")].concat(rows.map((row) => option(row[0], row[1]))),
    });

    const genres = [
      ["Action", "1"],
      ["Adult", "268929"],
      ["Adventure", "78"],
      ["Boys Love", "4"],
      ["Comedy", "5"],
      ["Crime", "268921"],
      ["Drama", "6"],
      ["Ecchi", "7"],
      ["Fantasy", "79"],
      ["Girls Love", "9"],
      ["Hentai", "268930"],
      ["Historical", "268922"],
      ["Horror", "530"],
      ["Isekai", "13"],
      ["Magical Girls", "268923"],
      ["Mature", "268931"],
      ["Mecha", "19"],
      ["Medical", "268924"],
      ["Mystery", "22"],
      ["Philosophical", "268925"],
      ["Psychological", "536"],
      ["Romance", "26"],
      ["Sci-Fi", "28"],
      ["Slice of Life", "538"],
      ["Smut", "268932"],
      ["Sports", "34"],
      ["Superhero", "268926"],
      ["Thriller", "38"],
      ["Tragedy", "268927"],
      ["Wuxia", "268928"],
      ["Aliens", "268933"],
      ["Animals", "268934"],
      ["Cooking", "268935"],
      ["Crossdressing", "268936"],
      ["Delinquents", "268937"],
      ["Demons", "268938"],
      ["Genderswap", "268939"],
      ["Ghosts", "268940"],
      ["Gyaru", "268941"],
      ["Harem", "268942"],
      ["Incest", "268943"],
      ["Loli", "268944"],
      ["Mafia", "268945"],
      ["Magic", "268946"],
      ["Martial Arts", "268947"],
      ["Military", "268948"],
      ["Monster Girls", "268949"],
      ["Monsters", "268950"],
      ["Music", "268951"],
      ["Ninja", "268952"],
      ["Office Workers", "268953"],
      ["Police", "268954"],
      ["Post-Apocalyptic", "268955"],
      ["Reincarnation", "268956"],
      ["Reverse Harem", "268957"],
      ["Samurai", "268958"],
      ["School Life", "268959"],
      ["Shota", "268960"],
      ["Supernatural", "268961"],
      ["Survival", "268962"],
      ["Time Travel", "268963"],
      ["Traditional Games", "268964"],
      ["Vampires", "268965"],
      ["Video Games", "268966"],
      ["Villainess", "268967"],
      ["Virtual Reality", "268968"],
      ["Zombies", "268969"],
      ["4-Koma", "268970"],
      ["Adaptation", "268973"],
      ["Anthology", "268971"],
      ["Award Winning", "268972"],
      ["Doujinshi", "268974"],
      ["Full Color", "268978"],
      ["Long Strip", "268976"],
      ["Oneshot", "268975"],
      ["Web Comic", "268977"],
      ["Josei", "268919"],
      ["Kodomo", "340652"],
      ["Seinen", "268920"],
      ["Shoujo", "268917"],
      ["Shounen", "268918"],
    ];

    return [
      select("Type", [
        ["Manga", "manga"],
        ["Manhwa", "manhwa"],
        ["Manhua", "manhua"],
        ["Other", "other"],
      ]),
      {
        type_name: "SelectFilter",
        name: "Content rating",
        state: 0,
        values: [
          ["Any", ""],
          ["Safe", "safe"],
          ["Suggestive", "suggestive"],
          ["Erotica", "erotica"],
          ["Pornographic", "pornographic"],
        ].map((row) => option(row[0], row[1])),
      },
      select("Genre", genres),
      select("Status", [
        ["Releasing", "releasing"],
        ["Completed", "finished"],
        ["On Hiatus", "on_hiatus"],
        ["Discontinued", "discontinued"],
        ["Not Yet Released", "not_yet_released"],
      ]),
      input("Author"),
      input("Release year from"),
      input("Release year to"),
      input("Min chapters"),
      input("Max chapters"),
      {
        type_name: "SelectFilter",
        name: "Sort",
        state: 0,
        values: [
          ["Best match", "relevance:desc"],
          ["Recently updated", "chapter_updated_at:desc"],
          ["Recently added", "created_at:desc"],
          ["Title (A-Z)", "title:asc"],
          ["Title (Z-A)", "title:desc"],
          ["Year (newest)", "year:desc"],
          ["Year (oldest)", "year:asc"],
          ["Highest rated", "score:desc"],
          ["Trending", "trending:desc"],
          ["Most viewed - 7 days", "views_7d:desc"],
          ["Most viewed - 30 days", "views_30d:desc"],
          ["Most viewed - all time", "views_total:desc"],
          ["Most followed", "follows_total:desc"],
        ].map((row) => option(row[0], row[1])),
      },
    ];
  }
}
