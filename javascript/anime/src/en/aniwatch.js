const mangayomiSources = [
  {
    "name": "Aniwatch",
    "id": 1746329058,
    "lang": "en",
    "baseUrl": "https://aniwatch.cx",
    "iconUrl": "https://raw.githubusercontent.com/gehrman-grace/Mangayomi-Extentions/main/image/Anime/en.aniwatch.png",
    "typeSource": "single",
    "itemType": 1,
    "version": "0.0.1",
    "pkgPath": "anime/src/en/aniwatch.js",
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

// Zoro.to renamed itself to Aniwatch in July 2023, then to HiAnime in March 2024,
// and the original service went offline in March 2026. aniwatch.cx is a copy
// running its own "mq" template: lists, search, details and episode rows are
// server-rendered, while playback is handed to third-party mirrors (vidnest,
// tryembed) which build the stream in their own player scripts.
class DefaultExtension extends MProvider {
  constructor() {
    super();
    this.client = new Client();
  }

  get ua() {
    return "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36";
  }

  get base() {
    return this.source.baseUrl;
  }

  get headers() {
    return {
      "User-Agent": this.ua,
      "Referer": this.base + "/",
    };
  }

  async get(url) {
    var res = await this.client.get(url, this.headers);
    return res.body || "";
  }

  async fetchDoc(path) {
    var url = path.indexOf("http") === 0 ? path : this.base + path;
    return new Document(await this.get(url));
  }

  // ------------------------------------------------------------------ lists

  parseCards(doc) {
    var list = [];
    var cards = doc.select("article.mq-card");
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var a = card.selectFirst("a.mq-card__hit") || card.selectFirst("a[href*='/anime/']");
      if (!a) continue;
      var href = a.attr("href") || "";
      if (!href) continue;
      var nameEl = card.selectFirst(".mq-card__name a span") || card.selectFirst(".mq-card__name a");
      var name = nameEl ? (nameEl.text || nameEl.attr("data-mq-en") || "").trim() : "";
      if (!name) {
        var img = card.selectFirst("img");
        name = img ? (img.attr("alt") || "").trim() : "";
        name = name.replace(/\s+poster$/i, "").trim();
      }
      if (!name) continue;
      var imgEl = card.selectFirst("img");
      var poster = imgEl ? imgEl.attr("src") || imgEl.attr("data-src") || "" : "";
      list.push({
        name: name,
        imageUrl: poster,
        link: href.indexOf("http") === 0 ? href : this.base + href,
      });
    }
    return list;
  }

  hasNextPage(doc) {
    var nav = doc.selectFirst("nav[aria-label*='agination'], .mq-pager");
    if (!nav) return false;
    var t = nav.text || "";
    return t.indexOf("Next") >= 0 || t.indexOf("›") >= 0;
  }

  get supportsLatest() {
    return true;
  }

  async getPopular(page) {
    var doc = await this.fetchDoc("/top-airing" + (page > 1 ? "?page=" + page : ""));
    return { list: this.parseCards(doc), hasNextPage: this.hasNextPage(doc) };
  }

  async getLatestUpdates(page) {
    var doc = await this.fetchDoc("/updates" + (page > 1 ? "?page=" + page : ""));
    return { list: this.parseCards(doc), hasNextPage: this.hasNextPage(doc) };
  }

  async search(query, page, filters) {
    var doc = await this.fetchDoc(
      "/search?q=" + encodeURIComponent(String(query || "").trim()) + (page > 1 ? "&page=" + page : "")
    );
    return { list: this.parseCards(doc), hasNextPage: this.hasNextPage(doc) };
  }

  // ----------------------------------------------------------------- detail

  async getDetail(url) {
    var doc = await this.fetchDoc(url);

    var nameEl = doc.selectFirst("h1.mq-banner__h") || doc.selectFirst("h1");
    var name = nameEl ? (nameEl.text || nameEl.attr("data-mq-en") || "").trim() : "";
    if (!name) {
      var og = doc.selectFirst('meta[property="og:title"]');
      if (og) name = (og.attr("content") || "").replace(/\s*\(.*$/, "").trim();
    }

    var img = doc.selectFirst(".mq-banner img") || doc.selectFirst("img");
    var imageUrl = img ? img.attr("src") || img.attr("data-src") || "" : "";

    var descEl = doc.selectFirst(".mq-fold[itemprop=description]") || doc.selectFirst(".mq-story .mq-fold") || doc.selectFirst(".mq-story");
    var description = descEl ? (descEl.text || "").trim() : "";

    var genre = [];
    var genreEls = doc.select("a[href*='/genre/']");
    for (var i = 0; i < genreEls.length; i++) {
      var g = (genreEls[i].text || "").trim();
      if (g && genre.indexOf(g) < 0) genre.push(g);
    }

    var status = 5;
    var facts = doc.select(".mq-facts li, .mq-facts span, dd");
    for (var j = 0; j < facts.length; j++) {
      var t = (facts[j].text || "").toLowerCase();
      if (t.indexOf("airing") >= 0) status = 0;
      else if (t.indexOf("finished") >= 0) status = 1;
      else if (t.indexOf("not yet") >= 0) status = 4;
    }

    var chapters = [];
    var rows = doc.select("a.mq-eprow");
    for (var k = 0; k < rows.length; k++) {
      var row = rows[k];
      var href = row.attr("href") || "";
      if (!href) continue;
      var num = row.attr("data-ep") || String(k + 1);
      var title = (row.attr("data-name") || "").trim();
      var b = row.selectFirst("b");
      if (b && (b.text || "").trim()) num = (b.text || "").trim();
      chapters.push({
        name: "Episode " + num + (title ? ": " + title : ""),
        url: href.indexOf("http") === 0 ? href : this.base + href,
        dateUpload: "",
      });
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

  // ------------------------------------------------------------------ video

  // The watch page carries data-mq-watch: {al, ep, lang, mirrors}. Each mirror
  // is a template with {al}/{ep}/{lang}; the players behind them build the
  // playlist in their own scripts.
  async getVideoList(url) {
    var html = await this.get(url);
    var m = html.match(/data-mq-watch="([^"]+)"/);
    if (!m) return [];
    var cfg;
    try {
      cfg = JSON.parse(this.decodeEntities(m[1]));
    } catch (e) {
      return [];
    }
    var al = cfg.al;
    var ep = cfg.ep;
    var mirrors = cfg.mirrors || {};
    var videos = [];
    var hosts = Object.keys(mirrors);
    for (var i = 0; i < hosts.length; i++) {
      var tpl = String(mirrors[hosts[i]] || "");
      if (!tpl) continue;
      var lang = cfg.lang || "sub";
      var streamUrl = tpl.replace("{al}", al).replace("{ep}", ep).replace("{lang}", lang);
      var direct = await this.resolveStream(streamUrl);
      if (direct) {
        videos.push({
          url: direct,
          quality: hosts[i],
          originalUrl: direct,
          headers: { Referer: this.base + "/" },
        });
      }
    }
    return videos;
  }

  // Mirror pages either list the playlist in their markup or hide it in the
  // player script; only a URL that is already a playlist here can be handed to
  // the player.
  async resolveStream(embedUrl) {
    try {
      var html = await this.get(embedUrl);
      var hit = html.match(/https?:[^"'\s\\]+\.m3u8[^"'\s\\]*/);
      if (hit) return hit[0];
      var fileHit = html.match(/"file"\s*:\s*"([^"]+\.m3u8[^"]*)"/);
      if (fileHit) return fileHit[1].replace(/\\\//g, "/");
    } catch (e) {}
    return "";
  }

  decodeEntities(s) {
    return String(s)
      .replace(/&quot;/g, '"')
      .replace(/&#0?39;/g, "'")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">");
  }
}
