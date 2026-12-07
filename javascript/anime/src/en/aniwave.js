const mangayomiSources = [
  {
    "name": "AniWave",
    "id": 1928374651,
    "lang": "en",
    "baseUrl": "https://aniwaves.tv",
    "iconUrl": "https://raw.githubusercontent.com/gehrman-grace/Mangayomi-Extentions/main/image/Anime/en.aniwave.png",
    "typeSource": "single",
    "itemType": 1,
    "version": "0.0.1",
    "pkgPath": "anime/src/en/aniwave.js",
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

// 9anime became Aniwave in 2023 and the original shut down in August 2024.
// aniwaves.tv is a copy of that site: its lists, search and episode endpoints
// are the classic Aniwave AJAX API (/ajax/home/widget/…, /ajax/anime/search,
// /ajax/episode/list/…), and each server's /ajax/sources?id=… hands back the
// stream URL directly.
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

  async post(url, body, headers) {
    var h = headers || this.ajaxHeaders;
    h["Content-Type"] = "application/x-www-form-urlencoded; charset=UTF-8";
    var res = await this.client.post(url, h, body);
    return res.body || "";
  }

  async ajaxJson(url, body) {
    var raw = body ? await this.post(url, body) : await this.get(url, this.ajaxHeaders);
    try {
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  // ------------------------------------------------------------------ lists

  // Cards are <div class="item"> … <a href="/watch/<slug>"><img …>, with the
  // title in .name (list pages) or in the poster's alt text (widgets).
  parseCards(html) {
    var doc = new Document(html);
    var list = [];
    var seen = {};
    // Search results put everything in <a class="item">, widgets in
    // <div class="item"><div class="inner">…<a href>
    var cards = doc.select("a.item");
    if (!cards.length) cards = doc.select(".item");
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var a = card.selectFirst("a[href*='/watch/']");
      if (!a && (card.attr("href") || "").indexOf("/watch/") >= 0) a = card;
      if (!a) continue;
      var href = a.attr("href") || "";
      if (!href) continue;
      var nameEl = card.selectFirst(".name") || card.selectFirst(".d-title");
      var name = nameEl ? (nameEl.text || "").trim() : "";
      if (!name) {
        var imgEl = card.selectFirst("img");
        name = imgEl ? (imgEl.attr("alt") || "").trim() : "";
        name = name.replace(/\s+(Japanese|English).*$/i, "").trim();
      }
      if (!name) name = (a.text || "").trim();
      if (!name) continue;
      var img = card.selectFirst("img");
      var poster = img ? img.attr("src") || img.attr("data-src") || "" : "";
      var link = href.indexOf("http") === 0 ? href : this.base + href;
      if (seen[link]) continue;
      seen[link] = true;
      list.push({ name: name, imageUrl: poster, link: link });
    }
    return list;
  }

  async widget(page, name) {
    var data = await this.ajaxJson(this.base + "/ajax/home/widget/" + name + (page > 1 ? "?page=" + page : ""));
    var html = data && data.result ? String(data.result) : "";
    return { list: this.parseCards(html), hasNextPage: false };
  }

  get supportsLatest() {
    return true;
  }

  async getPopular(page) {
    return await this.widget(page, "trending");
  }

  async getLatestUpdates(page) {
    // Only the trending widget is served by this build; the others answer with
    // an empty body.
    return await this.widget(page, "trending");
  }

  async search(query, page, filters) {
    var data = await this.ajaxJson(
      this.base + "/ajax/anime/search",
      "keyword=" + encodeURIComponent(String(query || "").trim())
    );
    var html = data && data.result && data.result.html ? String(data.result.html) : "";
    return { list: this.parseCards(html), hasNextPage: false };
  }

  // ----------------------------------------------------------------- detail

  async getDetail(url) {
    var html = await this.get(url);
    var doc = new Document(html);

    var name = "";
    var titleEl = doc.selectFirst("h1.title") || doc.selectFirst(".film-name") || doc.selectFirst("h1");
    if (titleEl) name = (titleEl.text || "").trim();

    var posterEl = doc.selectFirst(".film-poster") || doc.selectFirst(".poster img") || doc.selectFirst("img");
    var imageUrl = "";
    if (posterEl) {
      if (posterEl.attr("src")) imageUrl = posterEl.attr("src");
      else if (posterEl.attr("data-src")) imageUrl = posterEl.attr("data-src");
      else {
        var inner = posterEl.selectFirst("img");
        if (inner) imageUrl = inner.attr("src") || inner.attr("data-src") || "";
      }
    }

    var descEl = doc.selectFirst(".film-description") || doc.selectFirst(".synopsis");
    var description = descEl ? (descEl.text || "").trim() : "";

    var genre = [];
    var genreEls = doc.select("a[href*='/genres/'], a[href*='/genre/']");
    for (var i = 0; i < genreEls.length; i++) {
      var g = (genreEls[i].text || "").trim();
      if (g && genre.indexOf(g) < 0) genre.push(g);
    }

    var status = 5;
    var statusText = "";
    var rows = doc.select(".anime-info .item, .item");
    for (var j = 0; j < rows.length; j++) {
      var label = rows[j].selectFirst(".item-title");
      if (!label) continue;
      if ((label.text || "").toLowerCase().indexOf("status") < 0) continue;
      var content = rows[j].selectFirst(".item-content");
      if (content) statusText = (content.text || "").trim().toLowerCase();
    }
    if (statusText.indexOf("airing") >= 0) status = 0;
    else if (statusText.indexOf("finished") >= 0) status = 1;
    else if (statusText.indexOf("hiatus") >= 0) status = 2;
    else if (statusText.indexOf("not yet") >= 0) status = 4;

    var pageEl = doc.selectFirst("[data-id]");
    var animeId = pageEl ? pageEl.attr("data-id") || "" : "";
    if (!animeId) {
      var m = String(url).match(/\/watch\/(?:[^\/]*-)?(\d+)/);
      if (m) animeId = m[1];
    }

    var chapters = [];
    if (animeId) {
      var data = await this.ajaxJson(this.base + "/ajax/episode/list/" + animeId);
      var epHtml = data && data.result ? String(data.result) : "";
      if (epHtml) {
        var epDoc = new Document(epHtml);
        var eps = epDoc.select("a[href*='/ep-']");
        for (var k = 0; k < eps.length; k++) {
          var ep = eps[k];
          var href = ep.attr("href") || "";
          if (!href) continue;
          var num = ep.attr("data-num") || String(k + 1);
          var title = ep.attr("title") || "";
          var label2 = "";
          var dash = title.indexOf(" - ");
          if (dash >= 0) label2 = title.slice(dash + 3).trim();
          var epName = "Episode " + num + (label2 ? ": " + label2 : "");
          chapters.push({
            name: epName,
            url: href.indexOf("http") === 0 ? href : this.base + href,
            dateUpload: "",
          });
        }
        // The API lists the newest episode first.
        chapters.reverse();
      }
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

  async getVideoList(url) {
    var m = String(url).match(/\/watch\/(?:[^\/]*-)?(\d+)\/ep-([0-9.]+)/);
    if (!m) return [];
    var animeId = m[1];
    var ep = m[2];

    var serverJson = await this.ajaxJson(
      this.base + "/ajax/server/list?servers=" + animeId + "&eps=" + encodeURIComponent(ep)
    );
    var serverHtml = serverJson && serverJson.result ? String(serverJson.result) : "";
    if (!serverHtml) return [];

    var doc = new Document(serverHtml);
    var items = doc.select("[data-link-id]");
    var videos = [];
    for (var i = 0; i < items.length && videos.length < 4; i++) {
      var linkId = items[i].attr("data-link-id") || "";
      if (!linkId) continue;
      var typeEl = items[i].attr("data-type") || "";
      var srcJson = await this.ajaxJson(this.base + "/ajax/sources?id=" + encodeURIComponent(linkId));
      var streamUrl = "";
      if (srcJson && srcJson.result && srcJson.result.url) streamUrl = srcJson.result.url;
      if (!streamUrl) continue;
      var quality = "Auto";
      var label = items[i].selectFirst("a");
      if (label && (label.text || "").trim()) quality = (label.text || "").trim();
      else if (typeEl) quality = typeEl.toUpperCase();
      videos.push({
        url: streamUrl,
        quality: quality,
        originalUrl: streamUrl,
        headers: { Referer: this.base + "/" },
      });
    }
    return videos;
  }
}
