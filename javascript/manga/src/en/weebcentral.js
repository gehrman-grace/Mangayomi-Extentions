const mangayomiSources = [
  {
    name: "Weeb Central",
    id: 3105498874,
    lang: "en",
    baseUrl: "https://weebcentral.com",
    apiUrl: "",
    iconUrl: "https://raw.githubusercontent.com/gehrman-grace/Mangayomi-Extentions/main/image/Manga/en.weebcentral.png",
    typeSource: "single",
    itemType: 0,
    version: "0.2.0",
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
    pkgPath: "manga/src/en/weebcentral.js",
  },
];

class DefaultExtension extends MProvider {
  // The archive the source opens on:
  // https://weebcentral.com/search?display_mode=Full+Display&sort=Best+Match&order=Ascending
  //   &official=Any&anime=Any&adult=False&included_type=Manhwa
  //   &excluded_tag=Ecchi&excluded_tag=Harem&excluded_tag=Hentai&excluded_tag=Romance
  get defaultQuery() {
    return (
      "display_mode=Full+Display&sort=Best+Match&order=Ascending" +
      "&official=Any&anime=Any&adult=False&included_type=Manhwa" +
      "&excluded_tag=Ecchi&excluded_tag=Harem&excluded_tag=Hentai&excluded_tag=Romance"
    );
  }

  get siteBase() {
    return String(this.source.baseUrl).replace(/\/+$/, "");
  }

  get headers() {
    return {
      Referer: this.siteBase + "/",
      Accept: "text/html,application/xhtml+xml",
      "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
    };
  }

  async getBody(path) {
    const url = path.indexOf("http") === 0 ? path : this.siteBase + path;
    const res = await new Client().get(url, this.headers);
    if (res.statusCode !== 200) throw new Error(`Weeb Central ${res.statusCode} for ${url}`);
    return res.body || "";
  }

  decode(value) {
    return String(value || "")
      .replace(/&amp;/g, "&")
      .replace(/&#0?39;/g, "'")
      .replace(/&apos;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .trim();
  }

  // Every card in a results page: a poster link, a cover image and a title.
  parseList(html) {
    const list = [];
    const seen = {};
    const cards = String(html || "").split('<article class="bg-base-300 flex gap-4 p-4">').slice(1);
    for (const card of cards) {
      const link = /href="(https:\/\/weebcentral\.com\/series\/[^"]+)"/.exec(card);
      if (!link) continue;
      const href = link[1];
      if (seen[href]) continue;

      const image = /<img[^>]*src="([^"]+)"/.exec(card);
      const title =
        /alt="([^"]*) cover"/.exec(card) || /class="text-ellipsis[^"]*"[^>]*>([^<]+)</.exec(card);
      let name = title ? this.decode(title[1]) : "";
      if (!name) name = href.split("/").pop() || "";
      if (!name) continue;

      seen[href] = true;
      list.push({ name: name, imageUrl: image ? image[1] : "", link: href });
    }
    return list;
  }

  async browse(path) {
    const list = this.parseList(await this.getBody(path));
    return { list: list, hasNextPage: list.length >= 32 };
  }

  async getPopular(page) {
    const offset = (Math.max(parseInt(page), 1) - 1) * 32;
    return await this.browse(`/search/data?limit=32&offset=${offset}&${this.defaultQuery}`);
  }

  async getLatestUpdates(page) {
    const offset = (Math.max(parseInt(page), 1) - 1) * 32;
    return await this.browse(
      `/search/data?limit=32&offset=${offset}&display_mode=Full+Display` +
        "&sort=Latest+Updates&order=Descending&official=Any&anime=Any&adult=False"
    );
  }

  async search(query, page, filters) {
    const offset = (Math.max(parseInt(page), 1) - 1) * 32;
    const text = query ? String(query).trim() : "";
    const list = Array.isArray(filters) ? filters : [];
    if (!list.length && !text) return await this.getPopular(page);

    const byName = (name) => list.find((filter) => filter && filter.name === name);
    const choice = (name) => {
      const filter = byName(name);
      if (!filter || !filter.values || filter.state == null) return "";
      const option = filter.values[filter.state];
      return option && option.value != null ? String(option.value) : "";
    };
    const checked = (name) => {
      const group = byName(name);
      return group && Array.isArray(group.state)
        ? group.state.filter((box) => box && box.state).map((box) => String(box.value))
        : [];
    };
    const param = (key, value) =>
      key + "=" + encodeURIComponent(String(value)).replace(/%20/g, "+");

    // Every value mirrors the site's own advanced search form.
    const params = ["limit=32", "offset=" + offset, "display_mode=Full+Display"];
    const sort = choice("Sort") || "Best Match";
    const order = choice("Order") || "Ascending";
    params.push(param("sort", sort));
    params.push(param("order", order));
    params.push(param("official", choice("Official Translation") || "Any"));
    params.push(param("anime", choice("Anime Adaptation") || "Any"));
    params.push(param("adult", choice("Adult Content") || "False"));

    for (const type of checked("Series Type")) params.push(param("included_type", type));
    for (const status of checked("Series Status")) params.push(param("included_status", status));

    // Genres are tri-state: state 1 includes the tag, state 2 excludes it.
    const genres = byName("Genre");
    if (genres && Array.isArray(genres.state)) {
      for (const genre of genres.state) {
        if (!genre || !genre.value) continue;
        if (genre.state === 1) params.push(param("included_tag", genre.value));
        else if (genre.state === 2) params.push(param("excluded_tag", genre.value));
      }
    }

    if (text) params.push(param("text", text));
    return await this.browse("/search/data?" + params.join("&"));
  }

  seriesId(url) {
    const match = /\/(?:series|chapters)\/([A-Z0-9]+)/i.exec(String(url || ""));
    return match ? match[1] : "";
  }

  chapterId(url) {
    const parts = String(url || "").split("?")[0].split("/").filter(Boolean);
    return parts[parts.length - 1] || "";
  }

  meta(html, property) {
    const match = new RegExp('<meta property="og:' + property + '" content="([^"]*)"').exec(html);
    return match ? this.decode(match[1]) : "";
  }

  links(html, key) {
    const found = [];
    const regex = new RegExp("search\\?" + key + "=([^\"&]+)", "g");
    let match;
    while ((match = regex.exec(html)) !== null) {
      const value = this.decode(match[1].replace(/\+/g, " "));
      if (value && found.indexOf(value) < 0) found.push(value);
    }
    return found;
  }

  description(html) {
    const match = /<strong>\s*Description\s*<\/strong>\s*<p[^>]*>([\s\S]*?)<\/p>/.exec(html);
    if (!match) return "";
    return this.decode(
      match[1]
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<[^>]+>/g, "")
        .replace(/[ \t]+/g, " ")
    );
  }

  statusCode(status) {
    switch (String(status || "").toLowerCase()) {
      case "ongoing":
        return 0;
      case "complete":
      case "completed":
        return 1;
      case "hiatus":
        return 2;
      case "cancelled":
      case "canceled":
      case "dropped":
        return 3;
      case "upcoming":
        return 4;
      default:
        return 5;
    }
  }

  parseDate(value) {
    if (!value) return "";
    const ts = Date.parse(value);
    return Number.isNaN(ts) ? "" : String(ts);
  }

  async getDetail(url) {
    const html = await this.getBody(url.indexOf("http") === 0 ? url : this.siteBase + url);
    const series = this.seriesId(url) || this.seriesId(html);

    const title = this.meta(html, "title").replace(/\s*\|\s*Weeb Central\s*$/i, "");
    const status = this.links(html, "included_status")[0] || "";
    const types = this.links(html, "included_type");

    let chapters = [];
    if (series) {
      const listHtml = await this.getBody(`/series/${series}/full-chapter-list`);
      const rows = /<a href="\/chapters\/([A-Za-z0-9]+)"[^>]*>([\s\S]*?)<\/a>/g;
      const seen = {};
      let row;
      while ((row = rows.exec(listHtml)) !== null) {
        const chapterId = row[1];
        if (seen[chapterId]) continue;
        const block = row[2];
        const label = /<span class="">([^<]*)<\/span>/.exec(block);
        const date = /<time[^>]*datetime="([^"]+)"/.exec(block);
        seen[chapterId] = true;
        chapters.push({
          name: label ? this.decode(label[1]) : `Chapter ${chapters.length + 1}`,
          url: `${this.siteBase}/chapters/${chapterId}`,
          dateUpload: date ? this.parseDate(date[1]) : "",
        });
      }
    }

    return {
      name: title || (url.split("/").pop() || "").replace(/-/g, " "),
      link: this.siteBase + `/series/${series}`,
      imageUrl: this.meta(html, "image"),
      description: this.description(html),
      author: this.links(html, "author").join(", "),
      artist: "",
      genre: types.concat(this.links(html, "included_tag")),
      status: this.statusCode(status),
      chapters: chapters,
    };
  }

  async getPageList(url) {
    const chapter = this.chapterId(url);
    if (!chapter) throw new Error("Could not read a chapter id from " + url);
    const html = await this.getBody(`/chapters/${chapter}/images?is_prev=False`);
    const headers = { Referer: this.siteBase + "/" };
    const images = [];
    const regex = /<img[^>]*src="([^"]+)"/g;
    let match;
    while ((match = regex.exec(html)) !== null) {
      const src = match[1];
      if (!src || src.indexOf("/static/") >= 0) continue;
      images.push({ url: src, headers: headers });
    }
    if (!images.length) throw new Error("No pages found for this chapter.");
    return images;
  }

  // Mirrors https://weebcentral.com/search: Sort, Order, Official Translation,
  // Anime Adaptation, Adult Content, Series Status, Series Type and the
  // include/exclude genre (tag) list. Defaults match the source's archive URL.
  getFilterList() {
    const option = (name, value) => ({ type_name: "SelectOption", name: name, value: value });
    const select = (name, rows, state) => ({
      type_name: "SelectFilter",
      name: name,
      state: state || 0,
      values: rows.map((row) => option(row[0], row[1])),
    });
    const box = (name, value, state) => ({
      type_name: "CheckBox",
      name: name,
      value: value,
      state: !!state,
    });
    const pick = (name, rows) => ({
      type_name: "GroupFilter",
      name: name,
      state: rows.map((row) => box(row[0], row[1], row[2])),
    });

    const tags = [
      "Action", "Adult", "Adventure", "Comedy", "Doujinshi", "Drama", "Ecchi",
      "Fantasy", "Gender Bender", "Harem", "Hentai", "Historical", "Horror",
      "Isekai", "Josei", "Lolicon", "Martial Arts", "Mature", "Mecha", "Mystery",
      "Psychological", "Romance", "School Life", "Sci-fi", "Seinen", "Shotacon",
      "Shoujo", "Shoujo Ai", "Shounen", "Shounen Ai", "Slice of Life", "Smut",
      "Sports", "Supernatural", "Tragedy", "Yaoi", "Yuri", "Other",
    ];
    const excluded = ["Ecchi", "Harem", "Hentai", "Romance"];
    const genres = tags.map((name) => ({
      type_name: "TriState",
      name: name,
      value: name,
      state: excluded.indexOf(name) >= 0 ? 2 : 0,
      included: true,
      ignored: true,
      excluded: true,
    }));
    const section = (name) => ({ type_name: "HeaderFilter", name: name, type: "" });

    return [
      select("Sort", [
        ["Best Match", "Best Match"],
        ["Alphabet", "Alphabet"],
        ["Popularity", "Popularity"],
        ["Subscribers", "Subscribers"],
        ["Recently Added", "Recently Added"],
        ["Latest Updates", "Latest Updates"],
      ]),
      select("Order", [
        ["Ascending", "Ascending"],
        ["Descending", "Descending"],
      ]),
      select("Official Translation", [
        ["Any", "Any"],
        ["True", "True"],
        ["False", "False"],
      ]),
      select("Anime Adaptation", [
        ["Any", "Any"],
        ["True", "True"],
        ["False", "False"],
      ]),
      select(
        "Adult Content",
        [
          ["Any", "Any"],
          ["True", "True"],
          ["False", "False"],
        ],
        2
      ),
      pick("Series Status", [
        ["Ongoing", "Ongoing"],
        ["Complete", "Complete"],
        ["Hiatus", "Hiatus"],
        ["Canceled", "Canceled"],
      ]),
      pick("Series Type", [
        ["Manga", "Manga"],
        ["Manhwa", "Manhwa", true],
        ["Manhua", "Manhua"],
        ["OEL", "OEL"],
      ]),
      {
        type_name: "GroupFilter",
        name: "Genre",
        state: [section("Genre")].concat(genres),
      },
    ];
  }
}
