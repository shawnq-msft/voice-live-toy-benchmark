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
const usd = (n, digits = 6) => (n == null ? "待核算" : `$${n.toFixed(digits)}`);
const smoke = data.smoke;
const update = data.update;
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
  (data.demoVoices ? "换声试听未重跑模型，不改变实测指标。" : "");
el("example-source").textContent =
  scores || smoke
    ? "播放提问，或点击 A / B 试听同一轮的完整问答。"
    : "本地预览仅含合成提问（中文 Huihui、英文 Zira），没有实测回答。";
if (data.demoVoices) {
  el("example-source").textContent =
    `点击 A / B 听完整问答：Xiaoke HD Flash 提问，Yunxi（${data.demoVoices.role}）按原回答转写配音，保留原等待间隔。切换复测记录可比较两版回答，待测轮次可单听提问。`;
  el("tools-clock").textContent =
    "原时长从用户开口算到下次开口或会话结束，非配音时长。调用时间相对原提问开始，返回值来自本地模拟设备。";
}
el("breakdown").open = !smoke;
if (!smoke) el("breakdown").querySelector("summary").textContent = "模型指标与价格";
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
      `以上 ${h.attempts} 场含模拟用户约 ${usd(sum(h.rounds, "usd"), 5)}。全项目累计约 ${usd(h.spent, 5)}，含原输入合成 ${usd(data.fixedTtsUsd, 5)}${h.dubbing ? `、试听配音 ${usd(h.dubbing, 5)}` : ""}，按公开价折算，非账单。`,
    ),
  );
  if (update) {
    audit.querySelector("summary").textContent = `项目累计费用 · ${usd(h.spent, 5)}（含历史实验）`;
    audit.append(
      node(
        "p",
        `当前样本 ${update.attempts} 场、${update.turns} 轮，含 2 个独立探针，Agent 合计 ${usd(update.agentUsd, 8)}。CSV 只列本批次，探针不计入总结。其他历史实验费用仅计入项目累计。`,
      ),
    );
  }
  el("breakdown").after(audit);
}
el("score-controls").hidden = !scores;
el("pricing").append(
  `Agent 费用按六项 token 公开价估算，非账单。每轮均价 = 总费用 ÷ 用户轮数；每分钟 = 总费用 ÷ 原会话分钟数。含打断与工具续答，不含模拟用户或配音。${scores ? `固定输入 TTS ${usd(data.fixedTtsUsd)} 另计。` : ""} `,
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
const stages = [
  ["toStop", "说完 → 最后判停"],
  ["toCreate", "判停 → 创建响应"],
  ["toAudio", "创建响应 → API 首音"],
  ["toPlay", "API 首音 → 播放"],
];
function showUpdate() {
  const [flash, mini] = update.totals;
  document.body.classList.add("dated");
  el("status").textContent = `${update.date} · 阶段实测`;
  el("edition").hidden = el("latency").hidden = el("previous").hidden = false;
  el("download").textContent = `逐轮延迟与价格 CSV（含探针）↓`;
  el("brief-coverage").textContent =
    "本机连接东南亚资源。双模型仅覆盖 4 个中英文用例，另有 1 个单轮探针。55 个用例、199 题尚无双模型结果。正式矩阵和人工盲评未完成。";
  el("previous").textContent = el("conclusion").textContent;
  el("breakdown").querySelector("summary").textContent = "历史对照 · 500 ms 机器人复测与分语言价格";
  el("conclusion").textContent =
    `陪伴毛绒：Flash 可听首音中位数快约 ${((mini.buddy.median - flash.buddy.median) / 1000).toFixed(2)} 秒。指令机器人：Mini 快约 ${ms(flash.robot.median - mini.robot.median)}，工具调用也更准。两类合计，Flash 每轮费用低约 ${Math.round((1 - flash.money.perTurn / mini.money.perTurn) * 100)}%。每模型各测 20 轮，不能推及全部玩具。`;
  const metric = (label, fn) => [label, ...update.totals.map(fn)];
  table(
    "totals",
    ["当前实测 · 小可", "A · Flash 1", "B · GPT 2.1 Mini"],
    [
      metric("可听首音中位", (r) => ms(r.play.median)),
      metric("每轮均价", (r) => usd(r.money.perTurn)),
      metric("每分钟", (r) => usd(r.money.weightedPerMinute)),
      metric("API 首音中位", (r) => ms(r.api.median)),
      metric("毛绒 · 可听中位", (r) => ms(r.buddy.median)),
      metric("机器人 · 可听中位", (r) => ms(r.robot.median)),
      metric("机器人调用匹配", (r) => `${r.matched}/${r.checks}`),
      metric("插话后停声中位", (r) => ms(r.stop.median)),
      metric("Agent 合计", (r) => `${usd(r.money.total)} · ${r.turns} 轮`),
    ],
  );
  el("voice-profile").textContent =
    `中英文各两场：小悠 HD Flash 输入，Voice Live 原生小可 HD Flash 输出，Decision 1.1 + 流式转写。40 轮均有声，${sum(update.totals, "hits")} 轮在 1 秒内开始播放。转写如另计费需单独核账。`;
  const span = (value, format) => `${format(value.min)}–${format(value.max)}`;
  const range = (value) => `${Math.round(value.median)} [${span(value, Math.round)}]`;
  el("latency-finding").textContent =
    `两模型耗时最长的都是创建响应到收到首个有效音频包：Flash ${ms(flash.stages.toAudio.median)}，Mini ${ms(mini.stages.toAudio.median)}。`;
  table(
    "stages",
    ["每模型 20 轮", "Flash 1", "GPT 2.1 Mini"],
    [
      ...stages.map(([key, label]) => metric(label, (r) => range(r.stages[key]))),
      metric("说完 → 可听首音", (r) => range(r.play)),
    ],
  );
  table(
    "sample-range",
    ["每模型 4 场", "Flash 1", "GPT 2.1 Mini"],
    [
      metric("可听范围 · ms", (r) => span(r.play, Math.round)),
      metric("API 范围 · ms", (r) => span(r.api, Math.round)),
      metric("插话停声 · ms（2 次）", (r) => span(r.stop, Math.round)),
      metric("逐场每分钟中位", (r) => usd(r.money.perMinute.median)),
      metric("逐场每分钟范围", (r) => span(r.money.perMinute, (x) => usd(x, 5))),
    ],
  );
}
function compare() {
  if (smoke) {
    el("headline").hidden = false;
    const metric = (label, fn) => [label, ...smoke.totals.map((r) => (r.turns ? fn(r) : "未测"))];
    table(
      "totals",
      ["机器人 · 本次复测", "A · Flash 1", "B · GPT 2.1 Mini"],
      [
        metric("每轮均价", (r) => usd(r.money?.perTurn)),
        metric("每分钟", (r) => usd(r.money?.weightedPerMinute)),
        metric("Agent 总计", (r) => `${usd(r.money?.total)} · ${r.turns} 轮`),
        metric("首音中位数", (r) => ms(r.api?.median)),
        metric("打断停声中位数", (r) => ms(r.stop?.median)),
      ],
    );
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
      add("Agent 单场", (r) => usd(r.agentUsd));
      add("每轮均价", (r) => usd(r.agentUsd != null && r.turns ? r.agentUsd / r.turns : null));
      add("每分钟", (r) => usd(r.perMinute));
    }
    rows.push(["音频输出 / 百万 tokens", ...models.map((m) => `$${m.output}`)]);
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
      `本次仅比较 Advanced 机器人中英文 ${smoke.calls.length} 场。工具匹配：Flash ${matches[0]}，Mini ${matches[1]}。` +
      (new Set(missedStop?.map((p) => p.locale)).size === 2
        ? "中英文插话要求停舞后，下一轮查询显示 Flash 仍在跳舞，Mini 已停止。"
        : "") +
      `不代表全部玩具表现。`;
    el("breakdown").querySelector("summary").textContent = "分语言价格、延迟与工具表现";
    el("example-note").textContent =
      `视频来源 ${ready}/${coverage.length} 组达标。${last?.pilots && last.pilotPassed < last.pilots ? "自适应试跑偏离任务，不作为固定用例结果。" : ""}正式配对 ${data.verifiedPairs}/100。`;
    if (update) showUpdate();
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
      metric("每轮均价", (r) => usd(r.perTurn)),
      metric("加权 USD/min", (r) => usd(r.usd)),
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

for (const [id, name] of Object.entries(categories)) {
  for (const selector of ["category", "video-category"]) el(selector).add(new Option(name, id));
}
{
  const names = ["A · Flash 1", "B · GPT 2.1 Mini"];
  const exchange = el("exchange");
  const examples = el("examples");
  const sets = pairs.flatMap((pair) =>
    pair.ids.map((id, i) => ({
      ...pair,
      id,
      locale: i ? "en-US" : "zh-CN",
      turns: pair.turns.map((t) => ({ ...t, text: i ? t.en : t.zh, input: t.audio[i] })),
    })),
  );
  const rounds = smoke ? (data.history?.rounds ?? []).filter((r) => r.round && r.tests.length).reverse() : [];
  const selector = el("validation");
  rounds.forEach((r, i) =>
    selector.add(
      new Option(
        update ? `500 ms · 复测 ${r.round} 试听` : `复测 ${r.round}${i === 0 ? "（最新）" : ""}`,
        r.round,
      ),
    ),
  );
  const demoSource = el("example-source").textContent;
  if (update) {
    rounds.push({ round: "current", tests: update.tests });
    selector.add(new Option("当前实测 · 逐轮指标", "current", true, true), 0);
    const selectResults = (version) => {
      selector.value = version;
      for (const input of el("test-filters").querySelectorAll("select:not(#validation),input"))
        input.value = "";
      showSets();
    };
    el("paired-results").onclick = () => selectResults("current");
    el("listen-history").onclick = () =>
      selectResults(String(data.examples[picker.selectedIndex].validationRound));
  }
  selector.hidden = rounds.length < 2;
  el("example-count").textContent =
    `${sets.length} 个用例 · ${sum(data.balance, "turnsPerLanguage") * 2} 轮` +
    (data.examples?.length ? ` · ${data.examples.length} 组试听` : "");
  if (data.demoVoices)
    el("example-note").textContent +=
      " 机器人普通话第 3、4 轮提问已改写，仅用于试听。工具结果和价格来自原测试。";

  function showTools(pair, group) {
    el("tools-question").textContent = pair.text;
    el("tools-target").textContent =
      `${group} · 第 ${pair.turn} 轮 · ${pair.criterion}${pair.expected ? `（预期一次 ${pair.expected}）` : "（预期不调用）"}`;
    const panels = pair.answers.map((answer, i) => {
      const panel = node("article");
      const matched = answer.toolMatch == null ? "未判定" : answer.toolMatch ? "调用匹配" : "调用不匹配";
      panel.append(node("b", names[i]));
      if (answer.usd != null)
        panel.append(
          node("p", `本轮 ${usd(answer.usd, 8)} · ${usd(answer.perMinute)}/分钟`),
          node(
            "p",
            `原时长 ${(answer.durationMs / 1000).toFixed(2)} 秒 · API 首音 ${ms(answer.apiMs)} · 可听 ${ms(answer.playMs)}`,
          ),
        );
      if (answer.stages) {
        for (const [key, label] of stages) panel.append(node("p", `${label}：${ms(answer.stages[key])}`));
      }
      panel.append(node("p", `${answer.calls.length} 次 · ${matched}`));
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
    el("example-error").textContent = "音频加载失败，请检查网络后重试。";
    el("example-error").hidden = false;
  }
  function modelsFor(round, set, repeat = 1) {
    return models.map((m) =>
      round?.tests.find((r) => r.caseId === set.id && r.model === m.model && r.repeat === repeat),
    );
  }
  function answersFor(tests, turn, sample) {
    return models.map((_, i) => {
      const bill = tests[i]?.turns.find((item) => item.n === turn);
      const answer = sample?.answers[i];
      return bill || answer ? { ...bill, ...answer } : null;
    });
  }
  const picker = el("player-pair");
  if (update && data.examples?.length) {
    const tracks = [...el("player").querySelectorAll("audio")];
    const players = [exchange, ...tracks];
    for (const track of players) {
      track.addEventListener("play", () => {
        for (const other of players) if (other !== track) other.pause();
      });
    }
    el("player").hidden = el("answer-links").hidden = false;
    el("player-count").textContent =
      `${new Set(data.examples.map((p) => p.input)).size} 道题 · ${data.examples.length} 组对照`;
    data.examples.forEach((p, index) => {
      picker.add(
        new Option(`${language(p)} · ${p.text}（复测 ${p.validationRound} · 第 ${p.turn} 轮）`, index),
      );
    });
    picker.onchange = () => {
      resetPlayer();
      const pair = data.examples[picker.selectedIndex];
      const set = sets.find((s) => s.turns[pair.turn - 1]?.input === pair.input);
      const round = rounds.find((r) => r.round === pair.validationRound);
      const answers = answersFor(modelsFor(round, set, pair.repeat), pair.turn, pair);
      el("player-error").hidden = true;
      tracks.forEach((track, i) => {
        track.pause();
        track.setAttribute("aria-label", `${names[i]} · ${picker.selectedOptions[0].text} · 完整问答`);
        track.onerror = () => {
          el("player-error").textContent = `${names[i]} 音频加载失败，请检查网络后重试。`;
          el("player-error").hidden = false;
        };
        track.src = `./audio/${answers[i].name}`;
      });
      el("player-tools").onclick = () =>
        showTools(
          { ...pair, answers },
          `历史配音 · 复测 ${pair.validationRound} · ${language(pair)} · ${categories[pair.category]}`,
        );
    };
    picker.onchange();
  }
  exchange.onerror = playbackError;
  function playButton(pair, answer, i) {
    const title = answer ? names[i] : "听提问";
    const button = node("button", undefined, answer ? `play-pair model-${i}` : "play-query");
    button.append(node("span", title));
    if (answer) button.append(node("small", `${answer.seconds.toFixed(1)}s`));
    button.setAttribute("aria-label", `${title} · ${pair.text} · 播放或暂停${answer ? "完整问答" : "提问"}`);
    button.setAttribute("aria-pressed", "false");
    button.onclick = async () => {
      if (active === button && !exchange.paused) {
        exchange.pause();
        return;
      }
      if (active !== button) {
        resetPlayer();
        active = button;
        exchange.src = answer ? `./audio/${answer.name}` : `./audio/${pair.input}?v=testsets`;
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
  function turnRow(set, t, index, tests, sample, group) {
    const row = node("div", undefined, "example-row");
    const q = node("div", undefined, "question");
    const title = node("strong", t.text);
    title.lang = set.locale;
    const check =
      t.criterion +
      (t.pause ? ` · 停顿 ${t.pause} ms` : "") +
      (t.interrupt ? ` · 上轮播放 ${t.interrupt} ms 后插话` : "");
    const label = node("div", undefined, "turn-label");
    label.append(node("small", `第 ${index + 1} 轮`), playButton(t));
    if (update && !sample) {
      const clipIndex = data.examples.findIndex((p) => p.input === t.input);
      if (clipIndex !== -1) {
        const history = node("a", "听历史问答");
        history.href = "#player";
        history.onclick = () => {
          picker.selectedIndex = clipIndex;
          picker.onchange();
        };
        label.append(history);
      }
    }
    q.append(label, title, node("small", check));
    row.append(q);
    const answers = answersFor(tests, index + 1, sample);
    if (!answers.every(Boolean)) {
      row.classList.add("pending");
      row.append(node("small", scores ? "未选入试听" : "A / B 待测"));
      return row;
    }
    answers.forEach((a, i) => {
      const panel = node("div", undefined, "turn-result");
      if (a.name) panel.append(playButton(t, a, i));
      else panel.append(node("b", `${names[i]} · ${a.interrupted ? "被打断" : ms(a.playMs)}`));
      if (a.usd != null) panel.append(node("small", `${usd(a.usd)}/轮 · ${usd(a.perMinute)}/分`));
      const verdict =
        a.toolMatch === false
          ? "调用不匹配"
          : a.calls?.some((c) => c.result.error)
            ? "工具报错"
            : a.toolMatch
              ? "调用匹配"
              : "";
      if (verdict && (t.expected || a.calls?.length))
        panel.append(node("small", verdict, verdict === "调用匹配" ? "match" : "mismatch"));
      row.append(panel);
    });
    if (answers.every((a) => a.calls)) {
      const detail = node("button", "逐轮详情", "tool-button");
      detail.setAttribute("aria-haspopup", "dialog");
      detail.setAttribute("aria-label", `延迟、费用与工具详情 · ${group} · ${t.text}`);
      detail.onclick = () => showTools({ ...t, turn: index + 1, expected: t.expected, answers }, group);
      row.append(detail);
    }
    return row;
  }

  function showSets() {
    resetPlayer();
    const round = rounds.find((r) => String(r.round) === selector.value);
    const recent = round?.round === "current";
    el("example-source").textContent = recent
      ? "当前实测覆盖 4 个用例、20 题，另有 1 个单轮挥手探针，不计入总结。逐轮详情含延迟、费用和工具回执。提问试听为小可展示版，普通话机器人第 3、4 轮文案已改写；指标仍按原实测计算。回答原声未公开。"
      : demoSource;
    const clips = new Map(
      (data.examples ?? [])
        .filter((p) => !round || p.validationRound === round.round)
        .map((p) => [p.input, p]),
    );
    const term = el("test-search").value.trim().toLowerCase();
    const list = sets
      .map((set) => {
        const tests = modelsFor(round, set);
        const tested = tests.every(Boolean) || set.turns.some((t) => clips.has(t.input));
        return { set, tests, tested };
      })
      .filter(
        ({ set, tested }) =>
          (!el("test-language").value || set.locale === el("test-language").value) &&
          (!el("tier").value || set.tier === el("tier").value) &&
          (!el("category").value || set.category === el("category").value) &&
          (!el("test-state").value || tested === (el("test-state").value === "tested")) &&
          (!term ||
            [set.id, set.goal, categories[set.category], ...set.turns.map((t) => t.text)].some((s) =>
              s.toLowerCase().includes(term),
            )),
      )
      .sort(
        (a, b) =>
          Number(b.tested) - Number(a.tested) || (a.tested ? b.set.turns.length - a.set.turns.length : 0),
      );
    const turns = list.flatMap(({ set }) => set.turns);
    const playable = turns.filter((t) => clips.has(t.input)).length;
    const testedTurns = list.filter((r) => r.tested).reduce((n, r) => n + r.set.turns.length, 0);
    el("test-count").textContent = list.length
      ? `显示 ${list.length} 个用例 · ${turns.length} 轮　|　${recent ? `有指标 ${testedTurns}` : `完整 A/B 试听 ${playable}`} 轮` +
        (smoke
          ? ` · 被打断 ${list.filter(({ tests }) => tests.every(Boolean)).reduce((n, { tests }) => n + tests[0].turns.filter((t) => t.interrupted).length, 0)} 轮 · 待测 ${list.filter((r) => !r.tested).length} 个用例 / ${turns.length - testedTurns} 轮`
          : "")
      : "没有符合条件的测试用例。";
    examples.replaceChildren();
    for (const { set, tests, tested } of list) {
      const card = node("details", undefined, "panel test-case");
      card.open = tested || !!term;
      card.dataset.case = set.id;
      const group = `${language(set)} · ${set.tier === "basic" ? "Basic" : "Advanced"} · ${categories[set.category]}`;
      const summary = node("summary");
      summary.append(
        node("b", set.goal),
        node("span", `${group} · ${set.turns.length} 轮`),
        node(
          "small",
          tested
            ? recent
              ? set.turns.length === 1
                ? "独立探针"
                : "当前实测"
              : round
                ? `复测 ${round.round}`
                : "有试听"
            : scores
              ? "未选入试听"
              : "待测",
          tested ? "tested" : "",
        ),
      );
      card.append(summary);
      card.ontoggle = () => {
        if (!card.open && active && card.contains(active)) resetPlayer();
      };
      if (tests.every(Boolean)) {
        const prices = node("div", undefined, "case-prices");
        tests.forEach((test, i) =>
          prices.append(
            node(
              "small",
              `${names[i]}　${usd(test.money?.perTurn)}/轮 · ${usd(test.money?.weightedPerMinute)}/分`,
            ),
          ),
        );
        card.append(prices);
      }
      set.turns.forEach((t, index) => card.append(turnRow(set, t, index, tests, clips.get(t.input), group)));
      const refs = node("p", "玩法参考 · ", "refs");
      for (const ref of set.refs) {
        const video = videos.find((s) => s.id === ref.id);
        const clip = video.clips.find((c) => c.start === ref.from);
        const refLink = link(clip.href, `${language(video)} ${video.product} ${stamp(ref.from)} ↗`);
        refLink.title = `${clip.intent} → ${clip.behavior}`;
        refs.append(refLink, "　");
      }
      card.append(refs);
      examples.append(card);
    }
  }
  for (const select of el("test-filters").querySelectorAll("select")) select.onchange = showSets;
  el("test-search").oninput = showSets;
  showSets();
}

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
