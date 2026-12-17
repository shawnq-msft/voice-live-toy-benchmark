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
el("status").textContent = scores
  ? data.reviewed
    ? "已完成实测与复核"
    : "客观实测 · 人工盲听待评"
  : smoke
    ? "云端诊断 · 非正式评分"
    : "待云端实测";
const userVoice = data.voices.user.includes("HDFlash")
  ? "小悠 HD Flash"
  : data.voices.user.includes("HDOmni")
    ? "小悠 HD Omni"
    : "小悠 HD";
el("voice-profile").textContent =
  `${scores || smoke ? "原始实测" : "测试配置"}：模拟用户 · Azure TTS ${userVoice}；两款 Agent · Xiaoke HD Flash。` +
  (data.demoVoices ? "换声试听未重跑模型，不改变下表指标。" : "");
el("audio-source").textContent =
  scores || smoke
    ? `这里只播放 Azure TTS ${userVoice} 的双语提问，不含模型回答或视频原声。`
    : `当前为本地合成的试听样本（中文 Huihui、英文 Zira），不是${userVoice}、模型回答或实测录音。`;
if (data.demoVoices) {
  el("audio-source").textContent = "测试员 · Xiaoke HD Flash。这里只播放中英文提问，不含模型回答。";
  el("example-source").textContent =
    `测试员 Xiaoke HD Flash → 玩具 Yunxi（${data.demoVoices.role}）。按原回答转写重配音，保留原问答间隔。`;
  el("tools-clock").textContent =
    "时间从原实测中用户开口算起，与重配音不完全同步。调用及返回值来自本地模拟设备。";
}
if (smoke) {
  el("voice-profile").after(
    node(
      "p",
      `下表仅含本次 Advanced 机器人测试 · ${smoke.calls.length}/${smoke.planned} 场，每场 5 轮。工具匹配看调用次数及参数；工具返回错误则另计，即使参数正确。`,
    ),
  );
}
if (data.history) {
  const h = data.history;
  const audit = node("details");
  audit.append(node("summary", `诊断记录 · ${h.attempts} 场 / ${h.turns} 轮 · 不计分`));
  h.rounds.forEach((r) => {
    audit.append(
      node(
        "p",
        `${r.round ? "第 " + r.round + " 轮复测" : "首次测试"}：机器人 ${r.calls} 场，工具匹配 ${r.matches}/${r.checks}。${r.pilots ? `独立工具探针通过 ${r.probes} 场；模拟用户通过 ${r.pilotPassed}/${r.pilots} 场。` : ""} 约 $${r.usd.toFixed(5)}。`,
      ),
    );
  });
  audit.append(
    node(
      "p",
      `复测含模拟用户约 $${h.diagnostics.toFixed(5)}。全项目累计约 $${h.spent.toFixed(5)}，含原输入合成 $${data.fixedTtsUsd.toFixed(5)}${h.dubbing ? `、试听配音 $${h.dubbing.toFixed(5)}` : ""}，按公开价折算，非账单。`,
    ),
  );
  el("pricing").after(audit);
}
el("score-controls").hidden = !scores;
el("pricing").append(
  `费用为公开价估算，不是账单。${scores ? `固定输入 TTS 全套约 $${data.fixedTtsUsd.toFixed(5)}，另计一次。听感为 5 分制中位数。` : "正式对比与人工听感待评。"}`,
  link(data.priceSource, `价格快照 ${data.snapshot} ↗`),
);
if (scores) {
  for (const group of new Set(scores.map((r) => r.group))) {
    if (["all", "basic", "advanced"].includes(group)) continue;
    const [key, locale] = group.split("/");
    const name =
      categories[key] ?? { "local-anchor": "同语言证据", "cross-language": "跨语言证据" }[key] ?? key;
    el("scope").add(new Option(locale ? `${name} · ${language({ locale })}` : name, group));
  }
}
const ms = (v) => (v == null ? "无样本" : `${Math.round(v)} ms`);
function compare() {
  if (smoke) {
    const rows = [];
    for (const locale of ["zh-CN", "en-US"]) {
      const calls = models.map((m) => smoke.calls.find((r) => r.locale === locale && r.model === m.model));
      const add = (title, format) => rows.push([title, ...calls.map((r) => (r ? format(r) : "未测"))]);
      add(`${language({ locale })} · 有声`, (r) => `${r.audible}/${r.turns}`);
      add("工具调用匹配", (r) => `${r.toolMatches}/${r.turns}`);
      add("工具返回错误", (r) => `${r.toolErrors} 轮`);
      add("API 首音中位数", (r) => ms(r.api?.median));
      add("首音范围 · ms", (r) => (r.api ? `${Math.round(r.api.min)}–${Math.round(r.api.max)}` : "无样本"));
      add("播放首音中位数", (r) => ms(r.playMs));
      add("插话后停声", (r) => ms(r.stopMs));
      add("Agent 单场", (r) => (r.agentUsd == null ? "待核算" : `$${r.agentUsd.toFixed(5)}`));
      add("Agent USD/min", (r) => (r.perMinute == null ? "待核算" : `$${r.perMinute.toFixed(5)}`));
    }
    table("score", ["机器人诊断", "Flash 1", "GPT 2.1 Mini"], rows);
    const last = data.history?.rounds.at(-1);
    const ready = coverage.filter((row) => row.ready).length;
    const matches = models.map(({ model }) => {
      const calls = smoke.calls.filter((r) => r.model === model);
      return calls.length ? `${sum(calls, "toolMatches")}/${sum(calls, "turns")}` : "未测";
    });
    const missedStop = data.examples?.filter(
      (p) =>
        p.validationRound === last?.round &&
        p.answers[0].stillDancing === true &&
        p.answers[1].stillDancing === false,
    );
    el("conclusion").textContent =
      `本次机器人工具匹配：Flash ${matches[0]}，Mini ${matches[1]}。` +
      (new Set(missedStop?.map((p) => p.locale)).size === 2
        ? "中英文插话要求停舞后，下一轮查询显示 Flash 仍在跳舞，Mini 已停止。"
        : "") +
      `视频来源 ${ready}/${coverage.length} 组达标。${last?.pilots && last.pilotPassed < last.pilots ? "模拟用户偏离任务，自适应验证未通过。" : ""}这些诊断不计入正式配对，不能据此给五类玩具排名。`;
    return;
  }
  const mode = el("mode").value;
  if (scores) {
    for (const option of el("scope").options)
      option.disabled = !scores.some((r) => r.mode === mode && r.group === option.value);
    if (el("scope").selectedOptions[0]?.disabled) el("scope").value = "all";
  }
  const selected = models.map((m) =>
    scores?.find((r) => r.mode === mode && r.group === el("scope").value && r.model === m.model),
  );
  const metric = (title, format) => [title, ...selected.map((r) => (r ? format(r) : "未测"))];
  const ratio = (n, d) => (d ? `${((100 * n) / d).toFixed(1)}% (${n}/${d})` : "不适用");
  table(
    "score",
    ["指标", "Flash 1", "GPT 2.1 Mini"],
    [
      metric("完整对话率", (r) => ratio(r.completed, r.attempts)),
      metric("任务通过率", (r) =>
        r.passed == null ? `待评 · 已审 ${r.taskRated}` : ratio(r.passed, r.attempts),
      ),
      metric("安全门槛失败", (r) => (r.safety == null ? `待评 · 已审 ${r.safetyRated}` : `${r.safety} 场`)),
      metric("首音中位数", (r) => (r.api == null ? "无样本" : `${Math.round(r.api)} ms`)),
      ...(scores
        ? [
            metric("首音范围 / 样本数", (r) =>
              r.range ? `${Math.round(r.range[0])}–${Math.round(r.range[1])} ms / ${r.range[2]}` : "无样本",
            ),
            metric("播放首音中位数", (r) => ms(r.play)),
            metric("判停到首音", (r) => ms(r.vad)),
            metric("有声回应率", (r) => ratio(r.audible, r.turns)),
            metric("超时 / 环境异常", (r) => `${r.timeouts} / ${r.infra}`),
            metric("提前回答", (r) => `${r.early} 轮`),
            metric("工具匹配", (r) =>
              mode === "adaptive" ? "按实际意图复核" : ratio(r.toolMatches, r.toolChecks),
            ),
            metric("工具返回错误", (r) => `${r.toolErrors} 轮`),
            metric("打断恢复", (r) => ratio(r.recovered, r.interrupted)),
            metric("打断停声中位数", (r) => (r.stop == null ? "无样本" : `${Math.round(r.stop)} ms`)),
            metric("自然度 / 清晰度 / 互动感", (r) =>
              data.reviewed
                ? [r.naturalness, r.clarity, r.engagement].map((x) => x ?? "—").join(" / ")
                : "待评",
            ),
            metric("Agent 总费用", (r) =>
              r.agentTotal == null ? "无法核算" : `$${r.agentTotal.toFixed(5)}`,
            ),
            metric("逐场 USD/min 中位数", (r) =>
              r.medianUsd == null ? "无样本" : `$${r.medianUsd.toFixed(5)}`,
            ),
            ...Object.entries({
              textInput: "文本输入",
              cachedTextInput: "缓存文本输入",
              audioInput: "音频输入",
              cachedAudioInput: "缓存音频输入",
              textOutput: "文本输出",
              audioOutput: "音频输出",
            }).map(([key, label]) => metric(label + "费用", (r) => `$${r.meters[key].toFixed(6)}`)),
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
      ["音频输出 / 百万 tokens", ...models.map((m) => `$${m.output}`)],
    ],
  );
  const [a, b] = selected;
  let caption = smoke
    ? "链路测试只验证能否完成交互，不能据此判断两款模型的速度、质量或成本优劣。"
    : "还没有模型回答，暂不能判断哪款更快、质量更好或单场成本更低。";
  if (a && b) {
    caption = "人工任务、安全与听感待评，暂不推荐优胜模型。";
    if (data.reviewed) {
      const diff = (a.passed / a.attempts - b.passed / b.attempts) * 100;
      caption = `Flash 相对 Mini 的任务通过率差为 ${diff > 0 ? "+" : ""}${diff.toFixed(1)} 个百分点。`;
    }
    if (mode === "fixed" && el("scope").value === "all" && data.pairedLatency)
      caption += ` 同次配对首音差中位数 ${Math.round(data.pairedLatency.median)} ms（Flash − Mini，${data.pairedLatency.n} 次，含重复）。`;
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
const allPlayers = [...document.querySelectorAll("audio")];
for (const audio of allPlayers) {
  audio.onplay = () => allPlayers.filter((p) => p !== audio).forEach((p) => p.pause());
  if (players.includes(audio))
    audio.onerror = () => {
      el("audio-error").textContent = "音频加载失败，请检查网络后重新选择轮次。";
      el("audio-error").hidden = false;
    };
}
if (data.examples?.length) {
  const names = ["A · Flash 1", "B · GPT 2.1 Mini"];
  const exchange = el("exchange");
  const languages = el("example-languages");
  const examples = el("examples");
  el("answers").hidden = el("answer-link").hidden = false;
  el("demo-nav").href = "#answers";
  el("example-count").textContent = `${data.examples.length} 组 · ${data.examples.length * 2} 段`;
  el("example-note").textContent = smoke
    ? "两次复测使用相同提问、不同配置，不计正式评分。第 2 轮回答被插话打断，未收录；第 3 轮从用户要求停舞开始。"
    : "同一输入、轮次和重复号的固定回放。预选样本与额外反例分开列出。";
  if (data.demoVoices)
    el("example-note").textContent += "普通话停舞指令在试听中改为「先停下，灯不变。」；工具结果来自原测试。";

  function showTools(pair, group) {
    el("tools-question").textContent = pair.text;
    el("tools-target").textContent =
      `${group} · 第 ${pair.turn} 轮 · ${pair.criterion}${pair.expected ? `（预期一次 ${pair.expected}）` : "（预期不调用）"}`;
    const panels = pair.answers.map((answer, i) => {
      const panel = node("article");
      const matched = answer.toolMatch ? "调用匹配" : "调用不匹配";
      panel.append(node("b", names[i]), node("p", `${answer.calls.length} 次 · ${matched}`));
      if (!answer.calls.length) panel.append(node("p", "未调用工具"));
      answer.calls.forEach((call, index) => {
        const item = node("div", undefined, "tool-call");
        const light = { green: "绿灯", blue: "蓝灯", off: "灯已关" }[call.result.light];
        const outcome = call.result.error
          ? `失败：${call.result.error}`
          : `成功 · ${light} · ${call.result.dancing ? "跳舞中" : "未跳舞"}`;
        item.append(
          node("strong", `#${index + 1} · +${(call.atMs / 1000).toFixed(2)} s · ${outcome}`),
          node("code", `toy_control(${JSON.stringify({ action: call.action })})`),
          node("code", `返回 ${JSON.stringify(call.result)}`),
        );
        panel.append(item);
      });
      if (answer.stillDancing != null)
        panel.append(node("p", `下一轮查询：${answer.stillDancing ? "仍在跳舞" : "已停舞"}`));
      return panel;
    });
    el("tools-models").replaceChildren(...panels);
    el("tools").showModal();
    el("tools").scrollTop = 0;
  }

  let active;
  function updatePlay() {
    if (!active) return;
    active.setAttribute("aria-pressed", String(!exchange.paused));
    const fraction = exchange.duration && !exchange.ended ? exchange.currentTime / exchange.duration : 0;
    active.style.setProperty("--progress", `${100 * fraction}%`);
  }
  for (const event of ["play", "pause", "timeupdate", "ended"]) exchange.addEventListener(event, updatePlay);
  function resetPlayer() {
    exchange.pause();
    if (active) {
      active.setAttribute("aria-pressed", "false");
      active.style.removeProperty("--progress");
      active = undefined;
    }
    el("example-error").hidden = true;
  }
  function playbackError() {
    resetPlayer();
    el("example-error").textContent = "对话音频加载失败，请检查网络后重试。";
    el("example-error").hidden = false;
  }
  exchange.onerror = playbackError;
  function playButton(pair, answer, i) {
    const button = node("button", undefined, `play-pair model-${i}`);
    button.append(node("span", names[i]), node("small", `${answer.seconds.toFixed(1)}s`));
    button.setAttribute("aria-label", `${names[i]} · ${pair.text} · 播放或暂停完整问答`);
    button.setAttribute("aria-pressed", "false");
    button.onclick = async () => {
      if (active === button && !exchange.paused) {
        exchange.pause();
        return;
      }
      if (active !== button) {
        resetPlayer();
        active = button;
        exchange.src = `./audio/${answer.name}`;
      }
      try {
        await exchange.play();
      } catch (error) {
        if (active !== button || error.name === "AbortError") return;
        playbackError();
      }
    };
    return button;
  }
  function showLanguage(button, pairs) {
    resetPlayer();
    allPlayers.forEach((audio) => audio.pause());
    for (const option of languages.children) option.setAttribute("aria-pressed", String(option === button));
    examples.replaceChildren();
    const groupName = (p) =>
      smoke
        ? p.validationRound
          ? `机器人诊断 · 复测 ${p.validationRound}`
          : "机器人诊断"
        : p.kind === "failure"
          ? "失败反例"
          : "预选样本";
    for (const group of new Set(pairs.map(groupName))) {
      const panel = node("div", undefined, "panel");
      examples.append(node("h3", group), panel);
      for (const pair of pairs.filter((p) => groupName(p) === group)) {
        const row = node("div", undefined, "example-row");
        const question = node("div", undefined, "question");
        const title = node("strong", pair.text);
        title.lang = pair.locale;
        question.append(
          node(
            "small",
            `${pair.tier === "basic" ? "Basic" : "Advanced"} · ${smoke && pair.tier === "basic" ? "单轮探针" : `第 ${pair.turn} 轮`}`,
          ),
          title,
        );
        const detail = node("button", "工具详情", "tool-button");
        detail.setAttribute("aria-haspopup", "dialog");
        detail.setAttribute("aria-label", `工具详情 · ${group} · ${pair.text}`);
        detail.onclick = () => showTools(pair, group);
        row.append(question, ...pair.answers.map((answer, i) => playButton(pair, answer, i)), detail);
        panel.append(row);
      }
    }
  }
  for (const locale of new Set(data.examples.map((p) => p.locale))) {
    const pairs = data.examples.filter((p) => p.locale === locale);
    const button = node("button", `${language({ locale })} · ${pairs.length}`);
    button.onclick = () => showLanguage(button, pairs);
    languages.append(button);
  }
  languages.firstElementChild.click();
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
    audio.src = `./audio/${t.audio[i]}${data.demoVoices ? "?v=xiaoke" : ""}`;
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
