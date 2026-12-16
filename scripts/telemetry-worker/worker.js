/**
 * 《万法归宗》零成本陌生人试玩漏斗接收器（Cloudflare Workers + KV Free Tier，¥0/月）
 *
 * - POST /collect : 接收来自 src/platform/analytics.ts 的批量埋点
 * - GET  /stats?key=<ADMIN_KEY>&date=YYYY-MM-DD : 手机/电脑直接查看实时留存与广告漏斗看板
 *
 * 免费额度：Cloudflare Workers 每日 100,000 次免费请求，完全够 Stage 0~2 (500~2000 陌生人实测) 使用。
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function getTodayUtc8() {
  const now = new Date(Date.now() + 8 * 3600 * 1000);
  return now.toISOString().slice(0, 10);
}

function emptyDayStats(date) {
  return {
    date,
    uniquePlayers: {},
    steps: {
      launch: {},
      first_frame: {},
      m60: {},
      m180: {},
      m300: {},
      m600: {},
      d1_return: {},
      stage_start: {},
      wave3: {},
      wave5: {},
      stage_win: {},
      stage_end: {},
      ad_click: {},
      ad_complete: {},
      webgl_unsupported: {},
    },
    totals: {
      stage_start: 0,
      stage_end: 0,
      ad_click: 0,
      ad_complete: 0,
      ad_error: 0,
      first_frame_ms_sum: 0,
      first_frame_ms_count: 0,
    },
  };
}

function pct(num, den) {
  if (!den) return '0.0%';
  return `${((num / den) * 100).toFixed(1)}%`;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (request.method === 'POST' && (url.pathname === '/collect' || url.pathname === '/')) {
      try {
        const text = await request.text();
        if (!text || text.length > 64_000) {
          return new Response('payload too large', { status: 413, headers: CORS_HEADERS });
        }
        const body = JSON.parse(text);
        const events = Array.isArray(body.events) ? body.events : [];
        const pid = typeof body.playerId === 'string' ? body.playerId.slice(0, 40) : 'anon';
        const dayOffset = Number.isFinite(body.dayOffset) ? Number(body.dayOffset) : 0;
        const dateKey = getTodayUtc8();
        const kvKey = `funnel:${dateKey}`;

        const raw = env.FUNNEL_KV ? await env.FUNNEL_KV.get(kvKey) : null;
        const stats = raw ? JSON.parse(raw) : emptyDayStats(dateKey);

        stats.uniquePlayers[pid] = 1;
        if (dayOffset >= 1) {
          stats.steps.d1_return[pid] = 1;
        }

        for (const ev of events) {
          const name = ev?.event;
          const p = ev?.params || {};
          if (name === 'app_launch') {
            stats.steps.launch[pid] = 1;
          } else if (name === 'first_frame_rendered') {
            stats.steps.first_frame[pid] = 1;
            const ms = Number(p.duration_ms);
            if (Number.isFinite(ms) && ms > 0 && ms < 60_000) {
              stats.totals.first_frame_ms_sum += ms;
              stats.totals.first_frame_ms_count += 1;
            }
          } else if (name === 'webgl_unsupported') {
            stats.steps.webgl_unsupported[pid] = 1;
          } else if (name === 'session_heartbeat') {
            const m = Number(p.milestone_sec);
            if (m === 60) stats.steps.m60[pid] = 1;
            if (m === 180) stats.steps.m180[pid] = 1;
            if (m === 300) stats.steps.m300[pid] = 1;
            if (m === 600) stats.steps.m600[pid] = 1;
          } else if (name === 'stage_start') {
            stats.steps.stage_start[pid] = 1;
            stats.totals.stage_start += 1;
          } else if (name === 'wave_reach') {
            const w = Number(p.wave);
            if (!stats.steps.wave3) stats.steps.wave3 = {};
            if (!stats.steps.wave5) stats.steps.wave5 = {};
            if (w >= 3) stats.steps.wave3[pid] = 1;
            if (w >= 5) stats.steps.wave5[pid] = 1;
          } else if (name === 'stage_end') {
            stats.steps.stage_end[pid] = 1;
            stats.totals.stage_end += 1;
            if (!stats.steps.stage_win) stats.steps.stage_win = {};
            if (p.result === 'win') stats.steps.stage_win[pid] = 1;
          } else if (name === 'ad_click') {
            stats.steps.ad_click[pid] = 1;
            stats.totals.ad_click += 1;
          } else if (name === 'ad_complete') {
            stats.steps.ad_complete[pid] = 1;
            stats.totals.ad_complete += 1;
          } else if (name === 'ad_error') {
            stats.totals.ad_error += 1;
          }
        }

        if (env.FUNNEL_KV) {
          await env.FUNNEL_KV.put(kvKey, JSON.stringify(stats), { expirationTtl: 60 * 60 * 24 * 60 });
        }
        return new Response(JSON.stringify({ ok: true, accepted: events.length }), {
          status: 200,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      } catch {
        return new Response(JSON.stringify({ ok: false }), {
          status: 400,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
    }

    if (request.method === 'GET' && url.pathname === '/stats') {
      const key = url.searchParams.get('key') || '';
      if (env.ADMIN_KEY && key !== env.ADMIN_KEY) {
        return new Response('Unauthorized', { status: 401 });
      }
      const dateKey = url.searchParams.get('date') || getTodayUtc8();
      const raw = env.FUNNEL_KV ? await env.FUNNEL_KV.get(`funnel:${dateKey}`) : null;
      const stats = raw ? JSON.parse(raw) : emptyDayStats(dateKey);

      const uLaunch = Object.keys(stats.steps.launch).length || Object.keys(stats.uniquePlayers).length;
      const uFirst = Object.keys(stats.steps.first_frame).length;
      const uM60 = Object.keys(stats.steps.m60).length;
      const uM180 = Object.keys(stats.steps.m180).length;
      const uM300 = Object.keys(stats.steps.m300).length;
      const uM600 = Object.keys(stats.steps.m600).length;
      const uD1 = Object.keys(stats.steps.d1_return).length;
      const uStage = Object.keys(stats.steps.stage_start).length;
      const uWave3 = Object.keys(stats.steps.wave3 || {}).length;
      const uWave5 = Object.keys(stats.steps.wave5 || {}).length;
      const uWin = Object.keys(stats.steps.stage_win || {}).length;
      const uAdDone = Object.keys(stats.steps.ad_complete).length;
      const uWebglFail = Object.keys(stats.steps.webgl_unsupported).length;
      const avgFirstMs = stats.totals.first_frame_ms_count
        ? Math.round(stats.totals.first_frame_ms_sum / stats.totals.first_frame_ms_count)
        : 0;
      const ipu = uLaunch ? (stats.totals.ad_complete / uLaunch).toFixed(2) : '0.00';

      if (url.searchParams.get('format') === 'json') {
        return new Response(
          JSON.stringify(
            {
              date: dateKey,
              launchUsers: uLaunch,
              firstFrameUsers: uFirst,
              loadRate: pct(uFirst, uLaunch),
              avgFirstFrameMs: avgFirstMs,
              survival1m: pct(uM60, uLaunch),
              survival3m: pct(uM180, uLaunch),
              survival5m: pct(uM300, uLaunch),
              survival10m: pct(uM600, uLaunch),
              returningD1PlusUsers: uD1,
              stageStartUsers: uStage,
              wave3ReachUsers: uWave3,
              wave5ReachUsers: uWave5,
              stageWinUsers: uWin,
              adCompleteUsers: uAdDone,
              adCompleteTotal: stats.totals.ad_complete,
              adErrorTotal: stats.totals.ad_error,
              estimatedIpu: ipu,
              webglUnsupportedUsers: uWebglFail,
            },
            null,
            2
          ),
          { headers: { 'Content-Type': 'application/json;charset=UTF-8' } }
        );
      }

      const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>万法归宗 · 实测漏斗看板</title><style>body{font-family:-apple-system,BlinkMacSystemFont,sans-serif;background:#0b151c;color:#e5f2f5;padding:18px;max-width:680px;margin:0 auto}h1{color:#ffd566;font-size:20px}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border-bottom:1px solid #1e3745;padding:10px 8px;text-align:left}th{color:#7dd3fc}.ok{color:#4ade80;font-weight:700}.warn{color:#fbbf24;font-weight:700}</style></head><body><h1>⚔️ 《万法归宗》实测漏斗 (${dateKey})</h1><table><tr><th>核心漏斗指标</th><th>实测值</th><th>发行及格红线</th></tr><tr><td>启动人数 (UV)</td><td>${uLaunch} 人</td><td>≥ 500 陌生人样本</td></tr><tr><td>首帧加载完成率</td><td>${uFirst} (${pct(uFirst, uLaunch)}) · 均 ${avgFirstMs}ms</td><td>≥ 85%</td></tr><tr><td>WebGL2 不支持设备</td><td>${uWebglFail} 人</td><td>越低越好 (&lt; 3%)</td></tr><tr><td>1 分钟留存 / 3 分钟留存</td><td>${pct(uM60, uLaunch)} / ${pct(uM180, uLaunch)}</td><td>1分 ≥ 65%</td></tr><tr><td>5 分钟留存 / 10 分钟留存</td><td>${pct(uM300, uLaunch)} / ${pct(uM600, uLaunch)}</td><td>5分 ≥ 35%~40%</td></tr><tr><td>次日及以上回访人数</td><td>${uD1} 人</td><td>次留 ≥ 25%~30%</td></tr><tr><td>开局人数 / 完局次数</td><td>${uStage} 人 / ${stats.totals.stage_end} 局</td><td>首局完播 ≥ 50%</td></tr><tr><td>波次触达 (W3 / W5 / 通关)</td><td>${pct(uWave3, uStage)} / ${pct(uWave5, uStage)} / ${pct(uWin, uStage)}</td><td>首局通关 ≥ 55%</td></tr><tr><td>广告渗透 / 完播次 / 均 IPU</td><td>${uAdDone} 人 / ${stats.totals.ad_complete} 次 / <b>${ipu}</b></td><td>首日 IPU ≥ 4.0</td></tr><tr><td>广告异常报错次数</td><td>${stats.totals.ad_error} 次</td><td>0 或极低</td></tr></table></body></html>`;
      return new Response(html, { headers: { 'Content-Type': 'text/html;charset=UTF-8' } });
    }

    return new Response('Wanfa Telemetry Worker Ready', { status: 200, headers: CORS_HEADERS });
  },
};
