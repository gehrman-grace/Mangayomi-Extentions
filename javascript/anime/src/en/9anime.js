const mangayomiSources = [
  {
    "name": "9Anime",
    "id": 1847220136,
    "lang": "en",
    "baseUrl": "https://9anime.or.at",
    "iconUrl": "https://raw.githubusercontent.com/gehrman-grace/Mangayomi-Extentions/main/image/Anime/en.9anime.png",
    "typeSource": "single",
    "itemType": 1,
    "version": "0.0.4",
    "pkgPath": "anime/src/en/9anime.js",
    "isManga": false,
    "isNsfw": false,
    "hasCloudflare": false,
    "isFullData": false,
    "appMinVerReq": "0.5.0",
    "sourceCodeUrl": "",
    "dateFormat": "",
    "dateFormatLocale": "",
    "additionalParams": "",
    "sourceCodeLanguage": 1,
    "notes": "",
  },
];

// 9anime was rebranded to Aniwave in 2023 and Aniwave shut down in August 2024.
// 9anime.or.at is a copy running the "9animetv" WordPress theme: server-rendered
// lists, a JSON endpoint for the episode list (/wp-json/9animetv/v1/episodes/…)
// and MegaPlay embeds for playback.
//
// MegaPlay returns the stream encrypted as `enc` (AES-256-CBC) and its CDN
// refuses the master playlist without a signed `token`. Both the key/IV and the
// HMAC secret ship in plain text inside its own player scripts, the same values
// AniKoto uses.
var MEGAPLAY_ENC_KEY = "i?LMTAx0Q6,:}50U";              // padded to 32 bytes
var MEGAPLAY_ENC_IV = "W0;27ToaUpl_P%'c";               // 16 bytes
var MEGAPLAY_CDN_SECRET = "MpCdnT0k3n!9f2K#xQ7vL5mR8wN1pY4s";
var MEGAPLAY_TOKEN_TTL = 21600;

class DefaultExtension extends MProvider {
  constructor() {
    super();
    this.client = new Client();
  }

  get ua() {
    return "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36";
  }

  get headers() {
    return {
      "User-Agent": this.ua,
      "Referer": this.source.baseUrl + "/",
    };
  }

  get ajaxHeaders() {
    var h = this.headers;
    h["X-Requested-With"] = "XMLHttpRequest";
    h["Accept"] = "application/json, text/javascript, */*; q=0.01";
    return h;
  }

  async get(url, headers) {
    var res = await this.client.get(url, headers || this.headers);
    return res.body || "";
  }

  async fetchDoc(path) {
    var url = path.indexOf("http") === 0 ? path : this.source.baseUrl + path;
    return new Document(await this.get(url));
  }

  // ---------------------------------------------------------------- listing

  parseList(doc) {
    var list = [];
    var items = doc.select(".flw-item");
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var linkEl = item.selectFirst(".film-name a");
      if (!linkEl) continue;
      var href = linkEl.attr("href") || "";
      if (!href) continue;
      var img = item.selectFirst("img");
      var poster = img ? img.attr("src") || img.attr("data-src") || "" : "";
      var name = (linkEl.text || linkEl.attr("title") || "").trim();
      if (!name) continue;
      list.push({
        name: name,
        imageUrl: poster,
        link: href.indexOf("http") === 0 ? href : this.source.baseUrl + href,
      });
    }
    return list;
  }

  hasNextPage(doc) {
    var next = doc.selectFirst(".pagination li a[rel=next]");
    if (next) return true;
    var items = doc.select(".pagination li");
    for (var i = 0; i < items.length; i++) {
      if ((items[i].text || "").indexOf("›") >= 0) return true;
    }
    return false;
  }

  get supportsLatest() {
    return true;
  }

  // The listing the source opens on — most-watched action/adventure, which is
  // the browse 9anime.or.at shows when you pick those two genres:
  // /filter/?keyword=&type=&status=all&season=&language=&sort=mostWatched&year=&genre=3%2C4
  get defaultQuery() {
    return (
      "/filter/?keyword=&type=&status=all&season=&language=" +
      "&sort=mostWatched&year=&genre=3%2C4"
    );
  }

  async getPopular(page) {
    // The filter page ignores its page parameter and always answers with the
    // first page, so there is nothing past it.
    var doc = await this.fetchDoc(this.defaultQuery);
    return { list: this.parseList(doc), hasNextPage: false };
  }

  async getLatestUpdates(page) {
    var doc = await this.fetchDoc(page > 1 ? "/page/" + page + "/" : "/");
    return { list: this.parseList(doc), hasNextPage: this.hasNextPage(doc) };
  }

  async search(query, page, filters) {
    var q = encodeURIComponent(String(query || "").trim());
    var path = "/?s=" + q + (page > 1 ? "&page=" + page : "");
    var doc = await this.fetchDoc(path);
    return { list: this.parseList(doc), hasNextPage: this.hasNextPage(doc) };
  }

  // ----------------------------------------------------------------- detail

  infoRow(doc, title) {
    var items = doc.select(".anime-info .item, .block_area-content .item, .item");
    for (var i = 0; i < items.length; i++) {
      var label = items[i].selectFirst(".item-title");
      if (!label) continue;
      if ((label.text || "").trim().toLowerCase().indexOf(title.toLowerCase()) < 0) continue;
      var content = items[i].selectFirst(".item-content");
      return content ? content : null;
    }
    return null;
  }

  async getDetail(url) {
    var doc = await this.fetchDoc(url);

    var name = "";
    // The page heading — not the first .film-name, which on this theme belongs
    // to a suggestion card further up.
    var titleEl =
      doc.selectFirst(".film-infor .film-name") ||
      doc.selectFirst(".anime-detail .film-name") ||
      doc.selectFirst(".breadcrumb .active") ||
      doc.selectFirst("h1");
    if (titleEl) name = (titleEl.text || "").trim();
    if (!name) {
      var og = doc.selectFirst('meta[property="og:title"]');
      name = og ? (og.attr("content") || "").replace(/^Watch\s+/, "").replace(/\s+-\s+9anime$/, "").trim() : "";
    }

    var img = doc.selectFirst(".film-poster-img");
    var imageUrl = img ? img.attr("src") || img.attr("data-src") || "" : "";

    var descEl = doc.selectFirst(".film-description") || doc.selectFirst(".description");
    var description = descEl ? (descEl.text || "").trim() : "";

    var genre = [];
    var genreRow = this.infoRow(doc, "Genre");
    if (genreRow) {
      var links = genreRow.select("a");
      for (var i = 0; i < links.length; i++) {
        var g = (links[i].text || "").trim();
        if (g) genre.push(g);
      }
    }

    var status = 5;
    var statusRow = this.infoRow(doc, "Status");
    if (statusRow) {
      var s = (statusRow.text || "").trim().toLowerCase();
      if (s.indexOf("currently airing") >= 0 || s.indexOf("airing") >= 0) status = 0;
      else if (s.indexOf("finished") >= 0) status = 1;
      else if (s.indexOf("not yet") >= 0) status = 4;
      else if (s.indexOf("hiatus") >= 0) status = 2;
    }

    var chapters = [];
    var seriesEl = doc.selectFirst("[data-series]");
    var seriesId = seriesEl ? seriesEl.attr("data-series") : "";
    if (seriesId) {
      try {
        var raw = await this.get(
          this.source.baseUrl + "/wp-json/9animetv/v1/episodes/" + seriesId + "?active=0",
          this.ajaxHeaders
        );
        var data = JSON.parse(raw);
        if (data && data.pages) {
          var epDoc = new Document(String(data.pages));
          var eps = epDoc.select("a.ep-item");
          for (var j = 0; j < eps.length; j++) {
            var ep = eps[j];
            var href = ep.attr("href") || "";
            var id = ep.attr("data-id") || "";
            var num = ep.attr("data-number") || "";
            if (!href) continue;
            chapters.push({
              name: "Episode " + (num || String(j + 1)),
              url: href + "|" + id,
              dateUpload: "",
            });
          }
        }
      } catch (e) {}
    }

    return {
      name: name,
      imageUrl: imageUrl,
      description: description,
      genre: genre,
      status: status,
      link: url,
      chapters: chapters,
    };
  }

  // ----------------------------------------------------------------- video

  // The watch page hands its player a base64 of the MegaPlay embed, and the
  // embed's own markup carries the numeric id getSources takes. Episodes can
  // also be served by other hosts (my.1anime.site hands out a direct MP4), so
  // every listed server is tried until one yields a stream.
  async getVideoList(url) {
    var parts = String(url).split("|");
    var epId = parts.length > 1 ? parts[1] : "";
    if (!epId) return [];

    var serversRaw = await this.get(
      this.source.baseUrl + "/ajax/episode/servers?id=" + encodeURIComponent(epId),
      this.ajaxHeaders
    );
    var embeds = [];
    var blocks = serversRaw.split("server-item");
    for (var i = 1; i < blocks.length; i++) {
      var block = blocks[i];
      var em = block.match(/data-embed=\\?"([A-Za-z0-9+/=]+)\\?"/);
      if (!em) continue;
      var embed = this._b64dec(em[1]);
      if (!embed) continue;
      var labelMatch = block.match(/class=\\?"btn\\?"[^>]*>([^<]*)</);
      var typeMatch = block.match(/data-type=\\?"(\\w+)\\?"/);
      var label = labelMatch ? labelMatch[1].trim() : "";
      if (typeMatch) label = (label ? label + " " : "") + typeMatch[1].toUpperCase();
      embeds.push({ url: embed, label: label || "Auto" });
    }

    var videos = [];
    for (var j = 0; j < embeds.length && videos.length < 4; j++) {
      var found = await this.resolveEmbed(embeds[j].url, embeds[j].label);
      for (var k = 0; k < found.length && videos.length < 4; k++) videos.push(found[k]);
    }
    return videos;
  }

  // MegaPlay keeps the playlist encrypted behind getSources; other hosts (for
  // example my.1anime.site) put a plain <source src> in the embed page.
  async resolveEmbed(embed, label) {
    var origin = embed.match(/^https?:\/\/[^/]+/);
    var ref = origin ? origin[0] + "/" : "https://megaplay.buzz/";
    var embedPage = await this.get(embed, { "User-Agent": this.ua, "Referer": this.source.baseUrl + "/" });

    var direct = embedPage.match(/<source[^>]+src="([^"]+)"/i);
    // The 1anime host serves /stream/<token> with no file extension — it 302s
    // to the MP4 — so any http(s) <source> is taken.
    if (direct && /^https?:/i.test(direct[1])) {
      var url = direct[1].replace(/&amp;/g, "&");
      return [{ url: url, quality: label, originalUrl: url, headers: { Referer: ref } }];
    }

    var idMatch = embedPage.match(/data-id="(\d+)"/) || embedPage.match(/data-realid="(\d+)"/);
    if (!idMatch) return [];
    var langSel = /\/dub/.test(embed) ? "dub" : "sub";
    var srcRaw = await this.get(ref + "stream/getSources?id=" + idMatch[1] + "&type=" + langSel, {
      "User-Agent": this.ua,
      "Referer": embed,
      "X-Requested-With": "XMLHttpRequest",
      "Accept": "application/json, text/plain, */*",
    });

    var file = "";
    try {
      var data = JSON.parse(srcRaw);
      if (data && data.enc) file = this._decodeEncSources(data.enc);
      if (!file && data && data.sources) file = data.sources.file || (data.sources[0] && data.sources[0].file) || "";
    } catch (e) {
      var fm = srcRaw.match(/"file":"([^"]+)"/);
      if (fm) file = fm[1].replace(/\\\//g, "/");
    }
    if (!file) return [];
    file = this._signCdnUrl(file);
    return [{ url: file, quality: label, originalUrl: file, headers: { Referer: ref } }];
  }

  // ---------------------------------------------------------------- helpers

  // Pure-JS base64 — atob() is not available in Mangayomi's QuickJS runtime.
  _b64dec(s) {
    var t = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    s = String(s).replace(/[^A-Za-z0-9+/]/g, "");
    var out = "", i = 0;
    while (i < s.length) {
      var a = t.indexOf(s[i++]), b = t.indexOf(s[i++]);
      var c = t.indexOf(s[i++]), d = t.indexOf(s[i++]);
      if (a < 0 || b < 0) break;
      out += String.fromCharCode((a << 2) | (b >> 4));
      if (c >= 0) out += String.fromCharCode(((b & 15) << 4) | (c >> 2));
      if (d >= 0) out += String.fromCharCode(((c & 3) << 6) | d);
    }
    return out;
  }

  _bytesOf(str) {
    var out = [];
    for (var i = 0; i < str.length; i++) out.push(str.charCodeAt(i) & 0xff);
    return out;
  }

  _sha256(bytes) {
    var K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
      0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
      0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
      0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
      0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
      0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
      0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
      0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
      0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    var H = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ];
    var msg = bytes.slice();
    var bitLen = msg.length * 8;
    msg.push(0x80);
    while (msg.length % 64 !== 56) msg.push(0);
    msg.push(0, 0, 0, 0);
    msg.push((bitLen >>> 24) & 0xff, (bitLen >>> 16) & 0xff, (bitLen >>> 8) & 0xff, bitLen & 0xff);

    var rotr = function (x, n) { return ((x >>> n) | (x << (32 - n))) >>> 0; };
    var w = new Array(64);
    for (var off = 0; off < msg.length; off += 64) {
      for (var t = 0; t < 16; t++) {
        w[t] = ((msg[off + t * 4] << 24) | (msg[off + t * 4 + 1] << 16) |
                (msg[off + t * 4 + 2] << 8) | msg[off + t * 4 + 3]) >>> 0;
      }
      for (t = 16; t < 64; t++) {
        var s0 = (rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3)) >>> 0;
        var s1 = (rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10)) >>> 0;
        w[t] = (((w[t - 16] + s0) >>> 0) + ((w[t - 7] + s1) >>> 0)) >>> 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3];
      var e = H[4], f = H[5], g = H[6], h = H[7];
      for (t = 0; t < 64; t++) {
        var S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
        var ch = ((e & f) ^ (~e & g)) >>> 0;
        var temp1 = (((((h + S1) >>> 0) + ch) >>> 0) + ((K[t] + w[t]) >>> 0)) >>> 0;
        var S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
        var maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
        var temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e;
        e = (d + temp1) >>> 0;
        d = c; c = b; b = a;
        a = (temp1 + temp2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
      H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
      H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    var out = [];
    for (var i = 0; i < 8; i++) {
      out.push((H[i] >>> 24) & 0xff, (H[i] >>> 16) & 0xff, (H[i] >>> 8) & 0xff, H[i] & 0xff);
    }
    return out;
  }

  _hmacSha256(keyStr, msgStr) {
    var key = this._bytesOf(keyStr);
    if (key.length > 64) key = this._sha256(key);
    while (key.length < 64) key.push(0);
    var ipad = [], opad = [];
    for (var i = 0; i < 64; i++) { ipad.push(key[i] ^ 0x36); opad.push(key[i] ^ 0x5c); }
    var inner = this._sha256(ipad.concat(this._bytesOf(msgStr)));
    return this._sha256(opad.concat(inner));
  }

  _aesTables() {
    if (this._aesT) return this._aesT;
    var sbox = new Array(256);
    var inv = new Array(256);
    var p = 1, q = 1;
    do {
      p = (p ^ (p << 1) ^ (p & 0x80 ? 0x1b : 0)) & 0xff;
      q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 0xff;
      if (q & 0x80) q ^= 0x09;
      var x = (q ^ ((q << 1) | (q >>> 7)) ^ ((q << 2) | (q >>> 6)) ^
        ((q << 3) | (q >>> 5)) ^ ((q << 4) | (q >>> 4))) & 0xff;
      sbox[p] = x ^ 0x63;
    } while (p !== 1);
    sbox[0] = 0x63;
    for (var i = 0; i < 256; i++) inv[sbox[i]] = i;
    this._aesT = { sbox: sbox, inv: inv };
    return this._aesT;
  }

  _gmul(a, b) {
    var r = 0;
    for (var i = 0; i < 8; i++) {
      if (b & 1) r ^= a;
      var hi = a & 0x80;
      a = (a << 1) & 0xff;
      if (hi) a ^= 0x1b;
      b >>= 1;
    }
    return r & 0xff;
  }

  _expandKey(key) {
    var T = this._aesTables();
    var rcon = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];
    var nk = key.length / 4;
    var rounds = nk + 6;
    var w = [];
    for (var i = 0; i < nk; i++) {
      w.push([key[4 * i], key[4 * i + 1], key[4 * i + 2], key[4 * i + 3]]);
    }
    for (i = nk; i < 4 * (rounds + 1); i++) {
      var t = w[i - 1].slice();
      if (i % nk === 0) {
        t.push(t.shift());
        t = t.map(function (b) { return T.sbox[b]; });
        t[0] ^= rcon[i / nk - 1];
      } else if (nk > 6 && i % nk === 4) {
        t = t.map(function (b) { return T.sbox[b]; });
      }
      var prev = w[i - nk];
      w.push(t.map(function (b, j) { return b ^ prev[j]; }));
    }
    return { w: w, rounds: rounds };
  }

  _invShiftRows(s) {
    for (var r = 1; r < 4; r++) {
      var row = [s[r], s[4 + r], s[8 + r], s[12 + r]];
      for (var c = 0; c < 4; c++) s[c * 4 + r] = row[(c - r + 4) % 4];
    }
  }

  _invMixColumns(s) {
    for (var c = 0; c < 4; c++) {
      var a0 = s[c * 4], a1 = s[c * 4 + 1], a2 = s[c * 4 + 2], a3 = s[c * 4 + 3];
      s[c * 4] = this._gmul(a0, 14) ^ this._gmul(a1, 11) ^ this._gmul(a2, 13) ^ this._gmul(a3, 9);
      s[c * 4 + 1] = this._gmul(a0, 9) ^ this._gmul(a1, 14) ^ this._gmul(a2, 11) ^ this._gmul(a3, 13);
      s[c * 4 + 2] = this._gmul(a0, 13) ^ this._gmul(a1, 9) ^ this._gmul(a2, 14) ^ this._gmul(a3, 11);
      s[c * 4 + 3] = this._gmul(a0, 11) ^ this._gmul(a1, 13) ^ this._gmul(a2, 9) ^ this._gmul(a3, 14);
    }
  }

  _decryptBlock(block, sched) {
    var T = this._aesTables();
    var w = sched.w;
    var s = block.slice();
    var self = this;
    var addRound = function (round) {
      for (var c = 0; c < 4; c++) {
        for (var r = 0; r < 4; r++) s[c * 4 + r] ^= w[round * 4 + c][r];
      }
    };
    addRound(sched.rounds);
    for (var round = sched.rounds - 1; round >= 1; round--) {
      self._invShiftRows(s);
      for (var i = 0; i < 16; i++) s[i] = T.inv[s[i]];
      addRound(round);
      self._invMixColumns(s);
    }
    self._invShiftRows(s);
    for (var j = 0; j < 16; j++) s[j] = T.inv[s[j]];
    addRound(0);
    return s;
  }

  _aesCbcDecrypt(cipher, key, iv) {
    var sched = this._expandKey(key);
    var out = [];
    var prev = iv.slice();
    for (var off = 0; off + 16 <= cipher.length; off += 16) {
      var block = cipher.slice(off, off + 16);
      var plain = this._decryptBlock(block, sched);
      for (var i = 0; i < 16; i++) out.push(plain[i] ^ prev[i]);
      prev = block;
    }
    var pad = out[out.length - 1];
    if (pad >= 1 && pad <= 16 && out.length >= pad) {
      var ok = true;
      for (var k = out.length - pad; k < out.length; k++) if (out[k] !== pad) ok = false;
      if (ok) out = out.slice(0, out.length - pad);
    }
    return out;
  }

  _b64urlEncode(bytes) {
    var t = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    var out = "", i = 0, n = bytes.length;
    while (i < n) {
      var a = bytes[i++];
      out += t[a >> 2];
      if (i === n) { out += t[(a & 3) << 4]; break; }
      var b = bytes[i++];
      out += t[((a & 3) << 4) | (b >> 4)];
      if (i === n) { out += t[(b & 15) << 2]; break; }
      var c = bytes[i++];
      out += t[((b & 15) << 2) | (c >> 6)];
      out += t[c & 63];
    }
    return out;
  }

  _b64urlDecodeBytes(str) {
    return this._bytesOf(this._b64dec(String(str).replace(/-/g, "+").replace(/_/g, "/")));
  }

  _decodeEncSources(enc) {
    try {
      var key = this._bytesOf(MEGAPLAY_ENC_KEY);
      while (key.length < 32) key.push(0);
      var iv = this._bytesOf(MEGAPLAY_ENC_IV);
      while (iv.length < 16) iv.push(0);
      var plain = this._aesCbcDecrypt(this._b64urlDecodeBytes(enc), key.slice(0, 32), iv.slice(0, 16));
      var text = "";
      for (var i = 0; i < plain.length; i++) text += String.fromCharCode(plain[i]);
      var data = JSON.parse(text);
      if (typeof data === "string") return data;
      if (data && data.file) return data.file;
      if (Array.isArray(data) && data.length) return data[0].file || data[0].url || "";
    } catch (e) {}
    return "";
  }

  _signCdnUrl(url) {
    if (!url || /[?&]token=/.test(url)) return url;
    var m = String(url).match(/\/([a-f0-9]{32})\/([a-f0-9]{32})\//i);
    if (!m) return url;
    var path = m[1].toLowerCase() + "/" + m[2].toLowerCase();
    var msg = (Math.floor(Date.now() / 1000) + MEGAPLAY_TOKEN_TTL) + "|" + path;
    var token = this._b64urlEncode(this._bytesOf(msg)) + "." +
                this._b64urlEncode(this._hmacSha256(MEGAPLAY_CDN_SECRET, msg));
    return url + (url.indexOf("?") >= 0 ? "&" : "?") + "token=" + token;
  }
}
