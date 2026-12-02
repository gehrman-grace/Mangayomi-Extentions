const mangayomiSources = [
  {
    name: "Scythe Scans",
    id: 1594203776,
    lang: "en",
    baseUrl: "https://scythescans.com",
    apiUrl: "",
    iconUrl:
      "https://raw.githubusercontent.com/gehrman-grace/Mangayomi-Extentions/main/image/Manga/en.scythescans.png",
    typeSource: "single",
    itemType: 0,
    version: "0.1.0",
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
    pkgPath: "manga/src/en/scythescans.js",
  },
];

class DefaultExtension extends MProvider {
  // The archive the source opens on:
  // https://scythescans.com/manga/?genre%5B%5D=4&genre%5B%5D=16&status=&type=manhwa&order=
  get defaultQuery() {
    return "genre%5B%5D=4&genre%5B%5D=16&status=&type=manhwa&order=";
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
    if (res.statusCode !== 200) throw new Error(`Scythe Scans ${res.statusCode} for ${url}`);
    return res.body || "";
  }

  decode(value) {
    return String(value || "")
      .replace(/&amp;/g, "&")
      .replace(/&#0?39;/g, "'")
      .replace(/&#8217;/g, "’")
      .replace(/&#8216;/g, "‘")
      .replace(/&#8220;/g, "“")
      .replace(/&#8221;/g, "”")
      .replace(/&#8211;/g, "–")
      .replace(/&#038;/g, "&")
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  // Every series card in a listing page carries a poster, a title and a link.
  parseList(html) {
    const list = [];
    const seen = {};
    const cards = String(html || "").split('class="bsx"').slice(1);
    for (const card of cards) {
      const chunk = card.slice(0, 1600);
      const link = /<a href="(https:\/\/scythescans\.com\/manga\/[^"]+)" title="([^"]*)"/.exec(chunk);
      if (!link) continue;
      const href = link[1];
      if (seen[href]) continue;
      seen[href] = true;

      const image = /<img[^>]*src="([^"]+)"/.exec(chunk);
      list.push({
        name: this.decode(link[2]),
        imageUrl: image ? this.decode(image[1]) : "",
        link: href,
      });
    }
    return list;
  }

  async browse(path) {
    const html = await this.getBody(path);
    const list = this.parseList(html);
    return { list: list, hasNextPage: /class="next page-numbers"/.test(html) };
  }

  pageSuffix(page) {
    const number = Math.max(parseInt(page, 10) || 1, 1);
    return number > 1 ? `&page=${number}` : "";
  }

  async getPopular(page) {
    return await this.browse(`/manga/?${this.defaultQuery}${this.pageSuffix(page)}`);
  }

  async getLatestUpdates(page) {
    const number = Math.max(parseInt(page, 10) || 1, 1);
    return await this.browse(`/manga/?order=update${number > 1 ? `&page=${number}` : ""}`);
  }

  byName(filters, name) {
    return Array.isArray(filters) ? filters.find((filter) => filter && filter.name === name) : null;
  }

  // Read a SelectFilter's chosen value, falling back to the site default.
  selected(filters, name, fallback) {
    const filter = this.byName(filters, name);
    if (!filter || !Array.isArray(filter.values) || filter.state == null) return fallback;
    const option = filter.values[filter.state];
    return option && option.value != null ? String(option.value) : fallback;
  }

  checked(filters, name) {
    const group = this.byName(filters, name);
    if (!group || !Array.isArray(group.state)) return [];
    return group.state
      .filter((box) => box && box.state === true)
      .map((box) => String(box.value));
  }

  // The site's advanced search form: genre[] (repeatable), status, type, order.
  archivePath(filters, page) {
    const genres = this.checked(filters, "Genre");
    const parts = [];
    for (const genre of genres.length ? genres : ["4", "16"]) {
      parts.push(encodeURIComponent("genre[]") + "=" + encodeURIComponent(genre));
    }
    parts.push("status=" + encodeURIComponent(this.selected(filters, "Status", "")));
    parts.push("type=" + encodeURIComponent(this.selected(filters, "Type", "manhwa")));
    parts.push("order=" + encodeURIComponent(this.selected(filters, "Order by", "")));
    return `/manga/?${parts.join("&")}${this.pageSuffix(page)}`;
  }

  async search(query, page, filters) {
    const text = query ? String(query).trim() : "";
    if (!text) return await this.browse(this.archivePath(filters, page));
    const number = Math.max(parseInt(page, 10) || 1, 1);
    const path =
      `/?s=${encodeURIComponent(text)}&post_type=wp-manga` + (number > 1 ? `&paged=${number}` : "");
    return await this.browse(path);
  }

  statusCode(status) {
    const value = String(status || "").toLowerCase();
    if (value.indexOf("ongoing") >= 0) return 0;
    if (value.indexOf("complete") >= 0) return 1;
    if (value.indexOf("hiatus") >= 0) return 2;
    if (value.indexOf("dropped") >= 0 || value.indexOf("cancel") >= 0) return 3;
    if (value.indexOf("upcoming") >= 0) return 4;
    return 5;
  }

  parseDate(value) {
    if (!value) return "";
    const ts = Date.parse(this.decode(value));
    return Number.isNaN(ts) ? "" : String(ts);
  }

  detailBlock(html, label) {
    const regex = new RegExp(label + "\\s*<i[^>]*>([\\s\\S]*?)<\\/i>", "i");
    const match = regex.exec(html);
    return match ? this.decode(match[1].replace(/<[^>]+>/g, "")) : "";
  }

  description(html) {
    const match =
      /<div class="entry-content entry-content-single"[^>]*itemprop="description"[^>]*>([\s\S]*?)<\/div>/.exec(
        html
      ) || /class="description-summary"[^>]*>([\s\S]*?)<\/div>/.exec(html);
    if (!match) return "";
    return this.decode(
      match[1]
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/(p|div)>/gi, "\n")
        .replace(/<[^>]+>/g, "")
    );
  }

  chapters(html) {
    const start = html.indexOf('id="chapterlist"');
    const block = start >= 0 ? html.slice(start, html.indexOf("</ul>", start) + 5) : "";
    const chapters = [];
    const seen = {};
    const rows = /<a href="([^"]+)"[^>]*>\s*<span class="chapternum"[^>]*>\s*([^<]*)<\/span>\s*<span class="chapterdate">([^<]*)<\/span>/g;
    let row;
    while ((row = rows.exec(block)) !== null) {
      const url = row[1];
      if (seen[url]) continue;
      seen[url] = true;
      chapters.push({
        name: this.decode(row[2]),
        url: url,
        dateUpload: this.parseDate(row[3]),
      });
    }
    return chapters;
  }

  async getDetail(url) {
    const html = await this.getBody(url.indexOf("http") === 0 ? url : this.siteBase + url);

    const title = /<h1 class="entry-title"[^>]*>([\s\S]*?)<\/h1>/.exec(html);
    const image = /class="thumb"[\s\S]{0,600}?<img[^>]*src="([^"]+)"/.exec(html);
    const alternative = /<span class="alternative">([\s\S]*?)<\/span>/.exec(html);
    const genres = [];
    const genreBlock = /<span class="mgen">([\s\S]*?)<\/span>/.exec(html);
    if (genreBlock) {
      const links = /<a [^>]*>([^<]+)<\/a>/g;
      let link;
      while ((link = links.exec(genreBlock[1])) !== null) {
        const name = this.decode(link[1]);
        if (name && genres.indexOf(name) < 0) genres.push(name);
      }
    }

    return {
      name: title ? this.decode(title[1].replace(/<[^>]+>/g, "")) : "",
      link: url.indexOf("http") === 0 ? url : this.siteBase + url,
      imageUrl: image ? this.decode(image[1]) : "",
      description: this.description(html),
      author: this.detailBlock(html, "Author"),
      artist: this.detailBlock(html, "Artist"),
      genre: genres,
      status: this.statusCode(this.detailBlock(html, "Status")),
      alternativeTitles: alternative ? this.decode(alternative[1]) : "",
      chapters: this.chapters(html),
    };
  }

  // The reader page embeds its pages as {"images":[["url","url"]]}.
  imagesFromReader(html) {
    const key = html.indexOf('"images":');
    if (key < 0) return [];
    const start = html.indexOf("[", key);
    if (start < 0) return [];
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < html.length; i++) {
      const char = html[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === '"') inString = false;
        continue;
      }
      if (char === '"') inString = true;
      else if (char === "[") depth++;
      else if (char === "]") {
        depth--;
        if (depth === 0) {
          try {
            const parsed = JSON.parse(html.slice(start, i + 1));
            return parsed
              .map((row) => (Array.isArray(row) ? row : [row]))
              .reduce((all, row) => all.concat(row), [])
              .filter((value) => typeof value === "string" && value.length > 0);
          } catch (error) {
            return [];
          }
        }
      }
    }
    return [];
  }

  async getPageList(url) {
    const html = await this.getBody(url);
    const headers = { Referer: url.indexOf("http") === 0 ? url : this.siteBase + url };
    let images = this.imagesFromReader(html).map((image) => ({
      url: image.replace(/\\\//g, "/").trim(),
      headers: headers,
    }));
    if (!images.length) {
      const fallback = /id="readerarea"[^>]*>([\s\S]*?)<\/div>/.exec(html);
      if (fallback) {
        const regex = /<img[^>]*src="([^"]+)"/g;
        let match;
        while ((match = regex.exec(fallback[1])) !== null) {
          images.push({ url: match[1], headers: headers });
        }
      }
    }
    if (!images.length) throw new Error("No pages found for this chapter.");
    return images;
  }

  // Mirrors the site's Genre, Status, Type and Order by dropdowns.
  // Defaults reproduce the archive URL the source opens on
  // (Action + Adventure manhwa).
  getFilterList() {
    const option = (name, value) => ({ type_name: "SelectOption", name: name, value: value });
    const select = (name, rows, state) => ({
      type_name: "SelectFilter",
      name: name,
      state: state || 0,
      values: rows.map((row) => option(row[0], row[1])),
    });

    const genres = [
      ["Action", "4", true],
      ["Adventure", "16", true],
      ["Comedy", "5"],
      ["Cooking", "38"],
      ["Crazy MC", "122"],
      ["Crime", "46"],
      ["Demons", "13"],
      ["Drama", "6"],
      ["Dungeons", "121"],
      ["Ecchi", "17"],
      ["Fantasy", "7"],
      ["Ghosts", "20"],
      ["Gore", "102"],
      ["Harem", "12"],
      ["Historical", "28"],
      ["Horror", "18"],
      ["Isekai", "11"],
      ["Mafia", "70"],
      ["Magic", "31"],
      ["Martial Arts", "9"],
      ["Mecha", "55"],
      ["Monsters", "49"],
      ["murim", "118"],
      ["Mystery", "29"],
      ["Post-Apocalyptic", "100"],
      ["Reborn", "76"],
      ["Regression", "81"],
      ["Reincarnation", "14"],
      ["Return", "33"],
      ["Revenge", "119"],
      ["Romance", "26"],
      ["School Life", "24"],
      ["Sci-Fi", "23"],
      ["Seinen", "113"],
      ["Shounen", "34"],
      ["Slice of Life", "37"],
      ["Superhero", "47"],
      ["Supernatural", "19"],
      ["Survival", "21"],
      ["Thriller", "69"],
      ["Time Travel", "60"],
      ["Tragedy", "109"],
      ["Video Games", "93"],
      ["Villainess", "71"],
      ["Virtual Reality", "94"],
      ["Wuxia", "8"],
      ["Zombies", "103"],
    ];

    return [
      {
        type_name: "GroupFilter",
        name: "Genre",
        state: genres.map((row) => ({
          type_name: "CheckBox",
          name: row[0],
          value: row[1],
          state: row[2] === true,
        })),
      },
      select(
        "Status",
        [
          ["All", ""],
          ["Ongoing", "ongoing"],
          ["Completed", "completed"],
          ["Hiatus", "hiatus"],
        ],
        0
      ),
      select(
        "Type",
        [
          ["All", ""],
          ["Manga", "manga"],
          ["Manhwa", "manhwa"],
          ["Manhua", "manhua"],
          ["MangaToon", "comic"],
          ["Novel", "novel"],
        ],
        2
      ),
      select(
        "Order by",
        [
          ["Default", ""],
          ["A-Z", "title"],
          ["Z-A", "titlereverse"],
          ["Update", "update"],
          ["Added", "latest"],
          ["Popular", "popular"],
        ],
        0
      ),
    ];
  }
}
