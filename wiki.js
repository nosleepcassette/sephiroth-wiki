// Search, random article, light and dark. Everything else is plain pages.
(() => {
  const root = document.documentElement, q = document.getElementById("q"), found = document.getElementById("found");
  const keep = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch { return null; } };
  if (keep("theme")) root.dataset.theme = keep("theme");
  document.getElementById("theme").onclick = () => {
    const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    keep("theme", root.dataset.theme = dark ? "light" : "dark");
  };

  // Every article: [title, short description, file, other names, full text]
  let loading;
  const all = () => loading = loading || fetch("search.json").then(r => r.json()).then(rows => rows.map(([title, short, file, also, text]) =>
    ({ title, short, file, text, names: [title, title.replace(/ \([^)]*\)$/, ""), ...also].map(tidy) })), e => { loading = null; throw e; });

  const SAME = { coins: "pentacles", coin: "pentacles", disks: "pentacles", discs: "pentacles", pentacle: "pentacles", rods: "wands", staves: "wands", batons: "wands", clubs: "wands",
    cup: "cups", sword: "swords", wand: "wands", ace: "1", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10" };
  // Accents off, "the" off, number words to digits, so both spellings meet in the middle.
  const tidy = s => s.normalize("NFKD").replace(/[\u0300-\u036f\u0591-\u05c7'’]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()
    .split(" ").filter((w, i, a) => w !== "the" || a.length === 1).map(w => SAME[w] || w).join(" ");

  // How many letters apart two words are.
  const apart = (a, b) => {
    let row = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
      row = next;
    }
    return row[b.length];
  };

  const score = (a, want) => {
    let best = 0;
    for (const n of a.names) {
      if (n === want) return 100;
      if (n.startsWith(want)) best = Math.max(best, 80);
      else if ((" " + n).includes(" " + want)) best = Math.max(best, 60);
      else if (want.length > 3 && apart(n, want) <= (want.length > 6 ? 2 : 1)) best = Math.max(best, 50);
    }
    if (!best && want.length > 2) {
      const text = a.plain = a.plain || " " + tidy(a.short + " " + a.text);
      if (want.split(" ").every(w => text.includes(" " + w))) best = 20;
    }
    return best;
  };
  const search = async words => {
    const want = tidy(words);
    if (!want) return [];
    return (await all()).map(a => [score(a, want), a]).filter(x => x[0]).sort((x, y) => y[0] - x[0]);
  };
  const row = ([, a]) => {
    const link = document.createElement("a"), short = document.createElement("span");
    link.href = a.file + ".html"; link.textContent = a.title; short.textContent = a.short;
    return [link, short];
  };

  let on = -1, turn = 0;
  const close = () => { found.hidden = true; on = -1; };
  q.oninput = async () => {
    const mine = ++turn, hits = await search(q.value).catch(() => []);
    if (mine !== turn) return;
    found.replaceChildren(...hits.slice(0, 8).map(h => { const [link, short] = row(h); link.append(short); return link; }));
    on = -1; found.hidden = !hits.length;
  };
  q.onfocus = () => { all().catch(() => {}); if (q.value) q.oninput(); };
  q.onkeydown = e => {
    if (e.key === "Escape") return close();
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" || found.hidden) return;
    e.preventDefault();
    const links = [...found.children];
    on = (on + (e.key === "ArrowDown" ? 1 : -1) + links.length) % links.length;
    links.forEach((l, i) => l.classList.toggle("on", i === on));
    links[on].scrollIntoView({ block: "nearest" });
  };
  document.addEventListener("click", e => { if (!e.target.closest("form")) close(); });
  q.form.onsubmit = async e => {
    e.preventDefault();
    if (!q.value.trim()) return;
    turn++;
    if (on >= 0) return void (location.href = found.children[on].href);
    const hits = await search(q.value).catch(() => []), exact = hits.filter(h => h[0] === 100);
    location.href = exact.length === 1 ? exact[0][1].file + ".html" : "search.html?q=" + encodeURIComponent(q.value);
  };
  document.addEventListener("keydown", e => {
    if (e.key === "/" && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); q.focus(); }
  });
  document.getElementById("random").onclick = async e => {
    e.preventDefault();
    try { const a = await all(); location.href = a[Math.floor(Math.random() * a.length)].file + ".html"; } catch { location.href = "All_articles.html"; }
  };

  const results = document.getElementById("results"), asked = new URLSearchParams(location.search).get("q");
  if (results && asked) {
    q.value = asked;
    search(asked).then(hits => {
      const p = document.createElement("p"), ul = document.createElement("ul");
      p.textContent = hits.length ? `${hits.length} article${hits.length === 1 ? "" : "s"} for “${asked}”` : `There is no article for “${asked}”.`;
      ul.className = "index";
      ul.append(...hits.slice(0, 60).map(h => { const li = document.createElement("li"); li.append(...row(h)); return li; }));
      results.replaceChildren(p, ul);
    }, () => { results.textContent = "The search list did not load. Try again in a moment."; });
  }

  // Front page: six facts at random, and the way back to what you were reading.
  const facts = document.getElementById("facts");
  if (facts) {
    const items = [...facts.children];
    for (let n = 6; n < items.length; n) items.splice(Math.floor(Math.random() * items.length), 1)[0].remove();
    facts.append(...items.sort(() => Math.random() - .5)); facts.classList.add("ready");
  }
  const recent = (() => { try { return JSON.parse(keep("recent")) || []; } catch { return []; } })();
  if (document.querySelector(".categories")) {
    const file = location.pathname.split("/").pop(), title = document.querySelector("h1").textContent;
    keep("recent", JSON.stringify([[file, title], ...recent.filter(r => r[0] !== file)].slice(0, 10)));
  }
  const box = document.getElementById("recent");
  if (box && recent.length) {
    box.querySelector("ul").append(...recent.map(([file, title]) => { const li = document.createElement("li"), a = document.createElement("a"); a.href = file; a.textContent = title; li.append(a); return li; }));
    box.hidden = false;
  }

  // Practice reading: deal, guess, tap to check.
  const table = document.getElementById("practice");
  if (table) fetch("deck.json").then(r => r.json()).then(deck => {
    const SPREADS = { "One card": ["Today"], "Past, present, future": ["Past", "Present", "Future"], "Situation, obstacle, advice": ["Situation", "Obstacle", "Advice"],
      "You, me, us": ["You", "Me", "Us"], "Head, heart, body": ["Head", "Heart", "Body"],
      "Five-card cross": ["Centre", "What feeds it", "What it moves toward", "Above, conscious", "Below, underneath"],
      "Celtic Cross": ["Present", "Obstacle", "Aim", "Basis", "Passing", "Approaching", "You", "Surroundings", "Hopes and fears", "Outcome"] };
    const make = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
    const pick = make("select"), deal = make("button", "Deal"), flips = make("input"), label = make("label"), hand = make("div", "", "hand"), bar = make("div", "", "bar");
    pick.setAttribute("aria-label", "Spread"); pick.append(...Object.keys(SPREADS).map(n => new Option(n)));
    pick.value = keep("spread") in SPREADS ? keep("spread") : "Situation, obstacle, advice";
    flips.type = "checkbox"; flips.checked = keep("reversed") === "yes"; label.append(flips, " Include reversed cards");
    const go = () => {
      keep("spread", pick.value); keep("reversed", flips.checked ? "yes" : "no");
      const left = [...deck];
      hand.replaceChildren(...SPREADS[pick.value].map(place => {
        const [title, file, src, up, down] = left.splice(Math.floor(Math.random() * left.length), 1)[0], over = flips.checked && Math.random() < .5;
        const box = make("div", "", "drawn"), b = make("button"), img = make("img"), says = make("div", "Tap the card to check", "says");
        img.src = src; img.alt = title.replace(/ \(.*/, "") + (over ? ", reversed" : ""); if (over) img.className = "over";
        b.type = "button"; b.append(img); says.setAttribute("aria-live", "polite");
        b.onclick = () => { const a = make("a", title.replace(/ \(.*/, "") + (over ? " (reversed)" : "")); a.href = file + ".html"; says.replaceChildren(a, make("span", over ? down : up)); };
        box.append(make("h3", place), b, says); return box;
      }));
    };
    deal.type = "button"; deal.onclick = go; pick.onchange = go; flips.onchange = go;
    bar.append(pick, deal, label); table.replaceChildren(bar, hand); go();
  }).catch(() => {});

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
