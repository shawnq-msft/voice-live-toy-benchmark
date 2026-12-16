"use strict";
const el = (id) => document.getElementById(id);
const data = JSON.parse(el("dataset").textContent);
const { pairs, models, scores, videos, categories, coverage } = data;
const sum = (items, field) => items.reduce((n, item) => n + item[field], 0);
const stamp = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const language = (s) => (s.locale === "zh-CN" ? "普通话" : "英语");

function node(tag, text, className) {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (className) item.className = className;
  return item;
}
function link(href, text) {
  const a = node("a", text);
  a.href = href;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}
function table(id, labels, rows) {
  const target = el(id);
  target.replaceChildren();
  for (const [i, cells] of [labels, ...rows].entries()) {
    const tr = node("tr");
    cells.forEach((text, j) => {
      const cell = node(i && j ? "td" : "th", text);
      if (!i || !j) cell.scope = i ? "row" : "col";
      tr.append(cell);
    });
    target.append(tr);
  }
}
const rounds = sum(data.balance, "turnsPerLanguage");
for (const [title, value] of [
  ["普通话 / 英语用例", `${pairs.length} / ${pairs.length}`],
  ["双语输入轮数", `${rounds} + ${rounds}`],
  ["可定位交互视频", videos.length],
  ["模型有效配对 / 目标", `${data.verifiedPairs} / 100`],
]) {
  const metric = node("div");
  metric.append(node("strong", value), node("span", title));
  el("figures").append(metric);
}
const smoke = data.smoke;
el("status").textContent = scores ? "已完成实测与复核" : smoke ? "已做链路测试 · 待正式对比" : "待云端实测";
const userVoice = data.voices.user.includes("HDFlash")
  ? "小悠 HD Flash"
  : data.voices.user.includes("HDOmni")
    ? "小悠 HD Omni"
    : "小悠 HD";
el("voice-profile").textContent =
  `${scores ? "实测音色" : "测试配置"}：模拟用户 · Azure TTS ${userVoice}；两款 Agent · Xiaoke HD Flash。`;
el("audio-source").textContent =
  scores || smoke
    ? `播放本批次的 Azure TTS ${userVoice} 双语输入，不含模型回答或视频原声。`
    : `当前为本地合成的试听样本（中文 Huihui、英文 Zira），不是${userVoice}、模型回答或实测录音。`;
if (smoke) {
  const panel = node("details");
  panel.open = true;
  panel.append(
    node("summary", `机器人链路测试 · 已运行 ${smoke.calls.length}/${smoke.planned} 场，不计入正式对比`),
  );
  for (const call of smoke.calls) {
    const fields = [
      `${call.model} · ${language(call)} · ${call.passed ? "通过" : "未通过"}`,
      `有声回应 ${call.audible}/${call.turns} 轮，工具匹配 ${call.toolMatches}/${call.turns} 轮`,
    ];
    if (call.apiMs != null) fields.push(`首音中位数 ${Math.round(call.apiMs)} ms`);
    if (call.stopMs != null) fields.push(`打断停声 ${Math.round(call.stopMs)} ms`);
    if (call.agentUsd != null) fields.push(`Agent 约 $${call.agentUsd.toFixed(5)}`);
    panel.append(node("p", fields.join("；") + "。"));
  }
  panel.append(
    node("p", `整批输入合成另计约 $${data.fixedTtsUsd.toFixed(5)}。费用按公开价估算，不是账单。`, "fine"),
  );
  el("voice-profile").after(panel);
}
el("score-controls").hidden = !scores;
el("pricing").append(
  `Azure 标准音频输出公开价，USD / 百万 tokens，不是每分钟费用。${scores ? `固定输入 TTS 全套约 $${data.fixedTtsUsd.toFixed(5)}，另计一次。听感为 5 分制中位数。` : ""}`,
  link(data.priceSource, `价格快照 ${data.snapshot} ↗`),
);
function compare() {
  const mode = el("mode").value;
  el("scope").querySelector('[value="basic"]').disabled = mode === "adaptive";
  if (mode === "adaptive" && el("scope").value === "basic") el("scope").value = "advanced";
  const selected = models.map((m) =>
    scores?.find((r) => r.mode === mode && r.group === el("scope").value && r.model === m.model),
  );
  const metric = (title, format) => [title, ...selected.map((r) => (r ? format(r) : "未测"))];
  const ratio = (n, d) => `${((100 * n) / d).toFixed(1)}% (${n}/${d})`;
  table(
    "score",
    ["指标", "Flash 1", "GPT 2.1 Mini"],
    [
      metric("完整对话率", (r) => ratio(r.completed, r.attempts)),
      metric("任务通过率", (r) => ratio(r.passed, r.attempts)),
      metric("安全门槛失败", (r) => `${r.safety} 场`),
      metric("首音中位数", (r) => (r.api == null ? "无样本" : `${Math.round(r.api)} ms`)),
      ...(scores
        ? [
            metric("打断停声中位数", (r) => (r.stop == null ? "无样本" : `${Math.round(r.stop)} ms`)),
            metric("自然度 / 清晰度 / 互动感", (r) =>
              [r.naturalness, r.clarity, r.engagement].map((x) => x ?? "—").join(" / "),
            ),
            metric("Agent 总费用", (r) =>
              r.agentTotal == null ? "无法核算" : `$${r.agentTotal.toFixed(5)}`,
            ),
            ...(mode === "adaptive"
              ? [
                  metric("模拟用户另计", (r) =>
                    r.simulatorUsd == null ? "无法核算" : `$${r.simulatorUsd.toFixed(5)}`,
                  ),
                ]
              : []),
          ]
        : []),
      metric("加权 USD/min", (r) => (r.usd == null ? "无法核算" : `$${r.usd.toFixed(5)}`)),
      ["音频输出单价", ...models.map((m) => `$${m.output}`)],
    ],
  );
  const [a, b] = selected;
  let caption = smoke
    ? "链路测试只验证能否完成交互，不能据此判断两款模型的速度、质量或成本优劣。"
    : "还没有模型回答，暂不能判断哪款更快、质量更好或单场成本更低。";
  if (a && b) {
    const diff = (a.passed / a.attempts - b.passed / b.attempts) * 100;
    caption = `Flash 相对 Mini 的任务通过率差为 ${diff > 0 ? "+" : ""}${diff.toFixed(1)} 个百分点。`;
    if (a.safety || b.safety) caption += "存在安全门槛失败，须优先复核。";
    if (a.api != null && b.api != null)
      caption += ` 首音中位数差为 ${Math.round(a.api - b.api)} ms（负值为 Flash 较快）。`;
  }
  el("conclusion").textContent = caption;
}
el("mode").onchange = el("scope").onchange = compare;
compare();

let tier = "basic";
const players = [el("audio-zh"), el("audio-en")];
for (const audio of players) {
  audio.onplay = () => players.filter((p) => p !== audio).forEach((p) => p.pause());
  audio.onerror = () => {
    el("audio-error").textContent = "音频加载失败，请检查网络后重新选择轮次。";
    el("audio-error").hidden = false;
  };
}
for (const [id, name] of Object.entries(categories)) {
  for (const selector of ["category", "video-category"]) el(selector).add(new Option(name, id));
}
function showTurn(pair, n) {
  const t = pair.turns[n];
  [...el("turns").children].forEach((b, i) => b.setAttribute("aria-pressed", String(i === n)));
  el("zh").textContent = t.zh;
  el("en").textContent = t.en;
  el("audio-error").hidden = true;
  players.forEach((audio, i) => {
    audio.pause();
    audio.src = `./audio/${t.audio[i]}`;
  });
  el("check").textContent =
    `验收：${t.criterion}${t.pause ? `  ·  句中停顿 ${t.pause} ms` : ""}${t.interrupt ? `  ·  上轮播放 ${t.interrupt} ms 后尝试打断` : ""}`;
}
function scenario() {
  const pair = pairs[Number(el("scenario").value)];
  el("turns").replaceChildren();
  pair.turns.forEach((_, i) => {
    const button = node("button", `第 ${i + 1} 轮`);
    button.onclick = () => showTurn(pair, i);
    el("turns").append(button);
  });
  el("refs").replaceChildren("玩法参考 · ");
  for (const ref of pair.refs) {
    const video = videos.find((s) => s.id === ref.id);
    const clip = video.clips.find((c) => c.start === ref.from);
    const refLink = link(clip.href, `${language(video)} ${video.product} ${stamp(ref.from)} ↗`);
    refLink.title = `${clip.intent} → ${clip.behavior}`;
    el("refs").append(refLink, "　");
  }
  showTurn(pair, 0);
}
function selectTier(next) {
  tier = next;
  for (const button of el("tiers").children)
    button.setAttribute("aria-pressed", String(button.dataset.tier === tier));
  el("scenario").replaceChildren();
  pairs.forEach((p, i) => {
    if (p.tier === tier && p.category === el("category").value)
      el("scenario").add(new Option(`${p.goal} · ${p.turns.length} 轮`, i));
  });
  scenario();
}
for (const [id, title, desc] of [
  ["basic", "Basic · 基础玩具", "1–3 轮，简短问答、简单指令与短时记忆"],
  ["advanced", "Advanced · 进阶玩具", "4–8 轮，约束更新、打断恢复与多步任务"],
]) {
  const subset = data.balance.filter((row) => row.tier === id);
  const button = node("button");
  button.dataset.tier = id;
  button.append(
    node("strong", title),
    node("span", desc),
    node("small", `每种语言 ${sum(subset, "pairs")} 条 · ${sum(subset, "turnsPerLanguage")} 轮`),
  );
  button.onclick = () => selectTier(id);
  el("tiers").append(button);
}
el("scenario").onchange = scenario;
el("category").onchange = () => selectTier(tier);
selectTier(tier);

function videoSummary(locale) {
  const rows = coverage.filter((g) => g.locale === locale);
  return `${sum(rows, "videos")} 个视频、${sum(rows, "rounds")} 轮`;
}
const equalCount = videos.filter((s) => s.matched).length / 2;
const target = data.videoTargets;
const gaps = Object.entries(categories)
  .map(([id, name]) => {
    const missing = coverage
      .filter((g) => g.category === id && !g.ready)
      .map((g) => {
        const items = [
          ["videos", "个视频"],
          ["multi", "个连续多轮视频"],
          ["rounds", "轮交互"],
        ]
          .filter(([k]) => g[k] < target[k])
          .map(([k, unit]) => `${target[k] - g[k]} ${unit}`);
        return `${language(g)}缺 ${items.join("、")}`;
      });
    return missing.length ? `${name}：${missing.join("；")}` : "";
  })
  .filter(Boolean);
el("evidence").textContent =
  `普通话 ${videoSummary("zh-CN")}；英语 ${videoSummary("en-US")}。共 ${sum(coverage, "rounds")} 轮原片交互，不计入模型实测。分类等量子集每种语言各 ${equalCount} 个，按类型对齐数量，不代表内容一一对应。`;
el("quota").textContent =
  `每格为视频数 / 同话题连续 ≥ 3 轮的视频数 / 观察轮数，目标 ${target.videos} / ${target.multi} / ${target.rounds}。${coverage.filter((g) => g.ready).length} / ${coverage.length} 组达标。`;
if (gaps.length) {
  const details = node("details");
  details.append(node("summary", "查看各类缺口（分项可重叠）"), ...gaps.map((g) => node("p", g)));
  el("quota").after(details);
}
table(
  "coverage",
  ["玩具类型", "普通话", "英语", "等量 / 语种"],
  Object.entries(categories).map(([id, name]) => {
    const rows = coverage.filter((g) => g.category === id);
    return [
      name,
      ...rows.map((r) => `${r.videos} / ${r.multi} / ${r.rounds}`),
      Math.min(...rows.map((r) => r.videos)),
    ];
  }),
);
function library() {
  const sample = el("sample").value;
  const intro = sample === "intro";
  const term = el("search").value.trim().toLowerCase();
  const list = (intro ? data.intros : videos).filter(
    (v) =>
      (!el("video-category").value || v.category === el("video-category").value) &&
      (!el("language").value || v.locale === el("language").value) &&
      (sample !== "matched" || v.matched) &&
      (sample !== "multi" || v.multi) &&
      (!term ||
        [v.product, v.platform, v.title, ...(v.clips ?? []).flatMap((c) => [c.intent, c.behavior])]
          .join(" ")
          .toLowerCase()
          .includes(term)),
  );
  const root = el("library");
  root.replaceChildren();
  root.scrollTop = 0;
  el("found").textContent = !list.length
    ? "暂无符合条件的视频。"
    : intro
      ? `${list.length} 个产品介绍 · 仅作背景参考，未核实交互，不计入配额。`
      : `${list.length} 个视频 · ${list.reduce((n, v) => n + v.clips.length, 0)} 轮。展开查看时间码和摘要。抖音请手动定位，时间根据字幕或设备屏幕估算。`;
  const order = Object.keys(categories);
  list.sort(
    (a, b) =>
      order.indexOf(a.category) - order.indexOf(b.category) ||
      (sample === "matched" ? a.matched - b.matched : 0) ||
      b.locale.localeCompare(a.locale),
  );
  for (const v of list) {
    if (intro) {
      const p = node("p", `${v.platform} · ${v.product}　`);
      p.append(link(v.href, `${v.title} ↗`));
      root.append(p);
      continue;
    }
    const details = node("details");
    const summary = node("summary");
    const match = sample === "matched" ? `#${v.matched} · ` : "";
    summary.append(
      node("span", `${match}${language(v)} · ${categories[v.category]}`),
      node("b", `${v.product} · ${v.clips[0].intent}`),
      node("small", `${v.platform} · ${v.clips.length} 轮${v.multi ? " · 连续多轮" : ""}`),
    );
    details.append(summary);
    let lastTopic;
    let topicNumber = 0;
    for (const clip of v.clips) {
      if (clip.topic !== lastTopic) {
        lastTopic = clip.topic;
        topicNumber++;
        const turns = v.clips.filter((c) => c.topic === clip.topic).length;
        if (turns !== v.clips.length) details.append(node("p", `片段 ${topicNumber} · ${turns} 轮`, "topic"));
      }
      const p = node("p");
      p.append(
        link(clip.href, `${stamp(clip.start)}–${stamp(clip.end)} ↗`),
        ` ${clip.intent} → ${clip.behavior}`,
      );
      details.append(p);
    }
    root.append(details);
  }
}
for (const id of ["video-category", "language", "sample"]) el(id).onchange = library;
el("search").oninput = library;
library();
