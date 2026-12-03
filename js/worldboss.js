"use strict";
/* Balloon Defense — World Boss schedule and boards (5.0, two days a week since 5.2, set in master control since 5.3.1).
   The game rules for a World Boss run are in engine.ts. Each week has one boss and map, fought twice: Normal and
   Elite, each on its own day and hours, Philippine time (UTC+8). By default Normal is on Thursday and Elite on Friday,
   both 7:30 AM to 5:00 PM; master control can change the days and hours (WB_SCHED, profile.ts). Each day has its own
   board. The champion (gold on the Elite board, or on the Normal board if nobody played Elite) is announced one minute
   after the later of the two fights ends and wears the World Boss Legend border until the next champion is announced.
   Every PC works out the same boss and map from the week number, so no server is needed. Master control can pick the
   boss of a week instead (WB_PICKS, profile.ts).
   No DOM access at load time, so the tests can load this file too. */
const WB_EPOCH = Date.UTC(2026, 0, 2, 9, 0, 0); // Friday 2 Jan 2026, 5:00 PM in the Philippines
const WB_WEEK_MS = 7 * 864e5;
const WB_BASE = WB_EPOCH + 7 * 36e5; // Saturday 3 Jan 2026, 12:00 AM in the Philippines: an event's week runs Saturday to Friday
const WB_PH_MS = 8 * 36e5; // Philippine time is UTC+8
const WB_ANNOUNCE_MS = 60e3; // the champion is announced one minute after the last fight ends
const WB_FIRST = 45; // the first event on this schedule (Friday 20 Nov 2026); older scores were tests and never count
const WB_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** The clock. A function so the tests can move it. */
function wbNow() { return Date.now(); }
/** The event running or coming up this week (Saturday 12:00 AM to Friday midnight, PH time) at `now`. */
function wbWeek(now = wbNow()) { return Math.floor((now - WB_BASE) / WB_WEEK_MS); }
/** The schedule of event k: { n: { d, s, e }, e: { d, s, e } } (weekday, start and end minute, PH time). */
function wbSched(k) {
    let s = WS_DEFAULT;
    for (const x of (typeof WB_SCHED === 'undefined' ? [] : WB_SCHED))
        if (x.from <= k)
            s = x;
    return s;
}
/** One day of event k: Normal or Elite. */
function wbDayOf(k, elite) { return wbSched(k)[elite ? 'e' : 'n']; }
function wbDayStart(k, elite) { const x = wbDayOf(k, elite); return WB_BASE + k * WB_WEEK_MS + ((x.d + 1) % 7) * 864e5 + x.s * 60e3; }
function wbDayEnd(k, elite) { const x = wbDayOf(k, elite); return WB_BASE + k * WB_WEEK_MS + ((x.d + 1) % 7) * 864e5 + x.e * 60e3; }
/** When event k's last fight ends (the champion is announced a minute later), and when its Elite fight starts. */
function wbEndsAt(k) { return Math.max(wbDayEnd(k, false), wbDayEnd(k, true)); }
function wbStartsAt(k) { return wbDayStart(k, true); }
/** When event k's first fight starts. */
function wbFirstStart(k) { return Math.min(wbDayStart(k, false), wbDayStart(k, true)); }
/** Which fight is open at `now`: 'normal', 'elite' or '' (closed). */
function wbOpenMode(now = wbNow()) {
    const k = wbWeek(now);
    if (k < WB_FIRST)
        return '';
    for (const elite of [true, false])
        if (now >= wbDayStart(k, elite) && now < wbDayEnd(k, elite))
            return elite ? 'elite' : 'normal';
    return '';
}
/** True while a fight is open. */
function wbOpen(now = wbNow()) { return !!wbOpenMode(now); }
/** When the next fight starts (and which one it is). */
function wbNextStart(now = wbNow()) {
    for (let k = Math.max(WB_FIRST, wbWeek(now)), i = 0; i < 3; k++, i++) {
        const next = [false, true].map(elite => ({ at: wbDayStart(k, elite), elite, k })).filter(x => now < x.at).sort((a, b) => a.at - b.at)[0];
        if (next)
            return next;
    }
    return { at: wbDayStart(wbWeek(now) + 1, false), elite: false, k: wbWeek(now) + 1 };
}
function wbOpenEnd(now = wbNow()) { const m = wbOpenMode(now); return m ? wbDayEnd(wbWeek(now), m === 'elite') : 0; }
/** The last event whose champion has been announced, or -1 before the first one. */
function wbChampWeek(now = wbNow()) {
    let k = wbWeek(now);
    if (now < wbEndsAt(k) + WB_ANNOUNCE_MS)
        k--;
    return k >= WB_FIRST ? k : -1;
}
/** "7:30 AM": a minute of the day as a clock. */
function wbClockTxt(min) {
    const h = Math.floor(min / 60) % 24, m = min % 60;
    return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + (h < 12 ? ' AM' : ' PM');
}
/** "Thursday, 7:30 AM to 5:00 PM" (or "Thu 7:30 AM – 5:00 PM" short). */
function wbDayTxt(k, elite, short = false) {
    const x = wbDayOf(k, elite), day = WB_DAYS[x.d];
    return short ? day.slice(0, 3) + ' ' + wbClockTxt(x.s) + ' – ' + wbClockTxt(x.e) : day + ', ' + wbClockTxt(x.s) + ' to ' + wbClockTxt(x.e);
}
/** The event whose schedule to describe: the open one, or the next one. */
function wbSchedWeek(now = wbNow()) { return wbOpenMode(now) ? wbWeek(now) : wbNextStart(now).k; }
/** "Normal on Thursday, Elite on Friday, 7:30 AM to 5:00 PM (PH time)", or each with its own hours when they differ. */
function wbSchedTxt(k = wbSchedWeek(), short = false) {
    const n = wbDayOf(k, false), e = wbDayOf(k, true), same = n.s === e.s && n.e === e.e;
    if (short)
        return same ? 'Normal ' + WB_DAYS[n.d].slice(0, 3) + ' · Elite ' + WB_DAYS[e.d].slice(0, 3) + ' · ' + wbClockTxt(n.s) + ' – ' + wbClockTxt(n.e) + ' (PH time)'
            : 'Normal ' + wbDayTxt(k, false, true) + ' · Elite ' + wbDayTxt(k, true, true) + ' (PH time)';
    return same ? 'Normal on ' + WB_DAYS[n.d] + ', Elite on ' + WB_DAYS[e.d] + ', ' + wbClockTxt(n.s) + ' to ' + wbClockTxt(n.e) + ' (PH time)'
        : 'Normal on ' + wbDayTxt(k, false) + ', Elite on ' + wbDayTxt(k, true) + ' (PH time)';
}
/** "Friday at 5:01 PM": when event k's champion is announced (PH time). */
function wbAnnounceTxt(k = wbSchedWeek()) {
    const last = wbDayEnd(k, true) >= wbDayEnd(k, false) ? wbDayOf(k, true) : wbDayOf(k, false);
    return WB_DAYS[last.d] + ' at ' + wbClockTxt(last.e + 1);
}
/** "5:00 PM": a time as a PH clock. */
function wbPhClock(t) { const d = new Date(t + WB_PH_MS); return wbClockTxt(d.getUTCHours() * 60 + d.getUTCMinutes()); }
/** Where a run is kept in wbHist: "46" for the Elite fight of event 46, "46n" for its Normal fight.
    Results from before 5.2 were all on Fridays, so they stay on the Elite board. */
function wbKey(k, elite) { return String(k) + (elite ? '' : 'n'); }
/** A player's best run for one day of event k, only if it was set while that day was open (else null). */
function wbRunOf(p, k, elite = true) {
    const h = (p && p.wbHist || {})[wbKey(k, elite)];
    if (!h || k < WB_FIRST || !(+h.d > 0))
        return null;
    const at = +h.at || 0;
    return at >= wbDayStart(k, elite) && at <= wbDayEnd(k, elite) + WB_ANNOUNCE_MS ? h : null;
}
/** A player's score (damage) for one day of event k (else 0). */
function wbScoreOf(p, k, elite = true) { const h = wbRunOf(p, k, elite); return h ? +h.d : 0; }
/** The random boss and map of event k. One of 16 pairs, never the same pair two weeks in a row. */
function wbAutoPick(k) {
    let c = 0;
    for (let i = 0; i <= Math.max(0, k); i++) {
        const r = rng(i * 7919 + 101)();
        c = i === 0 ? Math.floor(r * 16) : (c + 1 + Math.floor(r * 15)) % 16;
    }
    return { k, combo: c, boss: WB_BOSSES[c % 4], map: WB_MAPS[Math.floor(c / 4)] };
}
/** The boss and map of event k: the boss picked in master control if there is one, else the random one. */
function wbPick(k) {
    const p = wbAutoPick(k), i = WB_BOSSES.findIndex(b => b.id === (typeof WB_PICKS === 'undefined' ? {} : WB_PICKS)[k]);
    return i < 0 ? p : { k, combo: p.combo - p.combo % 4 + i, boss: WB_BOSSES[i], map: p.map };
}
/** One day's board: each player's best run. Wins (all 5 tiers popped) first, fastest, then most lives left; then the
    rest by damage. */
function wbBoard(k, players = allPlayers(), elite = true) {
    return players.map(p => ({ p, h: wbRunOf(p, k, elite), d: wbScoreOf(p, k, elite) })).filter(x => x.h)
        .sort((a, b) => compareWb(a.h, b.h)).map((x, i) => Object.assign(x, { rank: i + 1 }));
}
/** A board row's result as plain text: "all 5 tiers in 18m 30s" or "tier 3 · 45,000 damage". */
function wbResultTxt(x) {
    const h = x.h || {}, s = Math.round(+h.t || 0);
    return h.won ? 'all 5 tiers in ' + Math.floor(s / 60) + 'm ' + String(s % 60).padStart(2, '0') + 's'
        : (h.tiers ? h.tiers + ' tier' + (h.tiers === 1 ? '' : 's') + ' · ' : '') + x.d.toLocaleString() + ' damage';
}
/** The champion: gold on the Elite board of the last announced event (or on its Normal board if nobody played Elite),
    or null. Only they wear the World Boss Legend border. */
function wbChamp(players = allPlayers(), now = wbNow()) {
    const k = wbChampWeek(now);
    if (k < 0)
        return null;
    let elite = true, top = wbBoard(k, players, true)[0];
    if (!top) {
        elite = false;
        top = wbBoard(k, players, false)[0];
    }
    return top ? { k, elite, p: top.p, d: top.d, h: top.h, boss: wbPick(k).boss } : null;
}
function refreshWbChamp(players = allPlayers(), now = wbNow()) {
    const c = wbChamp(players, now);
    WB_CHAMP_UID = c ? c.p.id.uid || '' : '';
    WB_CHAMP_CB = champBorderId(c && c.p.id.cb);
    return WB_CHAMP_UID;
}
/** "2d 4h", "3h 12m", "12m 05s": time left until `t`. */
function wbLeft(t, now = wbNow()) {
    const s = Math.max(0, Math.floor((t - now) / 1000)), d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
    return d ? d + 'd ' + h + 'h' : h ? h + 'h ' + m + 'm' : m + 'm ' + String(s % 60).padStart(2, '0') + 's';
}
/** Notifications about World Boss events this player hasn't been told about yet: the boss is here (on both fight days,
    while open), and the results of the last announced event (top 3, your medal). Each has a fixed id, so it is only added once. */
function wbNotes(players = allPlayers(), now = wbNow()) {
    const k = wbWeek(now), out = [], cur = wbPick(k), me = players.find(p => p.me), mode = wbOpenMode(now);
    if (mode)
        out.push({ id: 'wbstart-' + wbKey(k, mode === 'elite'), kind: 'wb', at: wbDayStart(k, mode === 'elite'),
            text: 'The World Boss is here (' + (mode === 'elite' ? 'Elite' : 'Normal') + '): ' + cur.boss.name + ' on ' + cur.map.name,
            sub: cur.boss.build + ' · open until ' + wbPhClock(wbDayEnd(k, mode === 'elite')) + ' today (PH time)' });
    const c = wbChampWeek(now), ch = c < 0 ? null : wbChamp(players, now), prev = ch ? wbBoard(c, players, ch.elite) : [];
    if (prev.length) {
        const p0 = wbPick(c), tag = ch.elite ? 'Elite' : 'Normal';
        out.push({ id: 'wbend-' + c, kind: 'wb', at: wbEndsAt(c) + WB_ANNOUNCE_MS, av: avatarOf(prev[0].p.id),
            text: p0.boss.name + ' is over. Champion (' + tag + '): ' + prev[0].p.id.name + ' (' + wbResultTxt(prev[0]) + ')',
            sub: prev.slice(1, 3).map(x => (x.rank === 2 ? 'Silver: ' : 'Bronze: ') + x.p.id.name + ' (' + wbResultTxt(x) + ')').join(' · ') });
        const mine = me && prev.find(x => x.p.key === me.key);
        if (mine && mine.rank <= 3)
            out.push({ id: 'wbmedal-' + c, kind: 'medal', at: wbEndsAt(c) + WB_ANNOUNCE_MS + 1, av: avatarOf(me.id),
                text: 'You won ' + ['gold', 'silver', 'bronze'][mine.rank - 1] + ' (' + tag + ') against ' + p0.boss.name + '!',
                sub: mine.rank === 1 ? 'You are the World Boss Champion! 10 Champion borders are yours for 7 days: pick one in Edit profile.' : wbResultTxt(mine) });
    }
    return out;
}
