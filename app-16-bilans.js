/* Rangueil FC - Bilans par periode (vacances scolaires, zone C)
   Partie 16/16 de l'application interne : bilans calcules a partir des
   matchs deja saisis, plus un message pret a coller dans WhatsApp. */

// Calendrier scolaire 2026-2027 — zone C (academie de Toulouse).
// Une periode va d'une reprise de cours a la suivante : les matchs joues
// pendant les vacances restent donc rattaches au bilan de cette periode.
const PERIODES_SCOLAIRES = [
    { id: 'toussaint-2026', label: 'Toussaint 2026', sousTitre: 'Rentrée → Toussaint', debut: '2026-09-01', fin: '2026-11-02' },
    { id: 'noel-2026', label: 'Noël 2026', sousTitre: 'Toussaint → Noël', debut: '2026-11-02', fin: '2027-01-04' },
    { id: 'hiver-2027', label: 'Hiver 2027', sousTitre: 'Noël → Hiver', debut: '2027-01-04', fin: '2027-02-22' },
    { id: 'printemps-2027', label: 'Printemps 2027', sousTitre: 'Hiver → Printemps', debut: '2027-02-22', fin: '2027-04-19' },
    { id: 'fin-saison-2027', label: 'Fin de saison', sousTitre: 'Printemps → Été', debut: '2027-04-19', fin: '2027-09-02' }
];

let periodesBilanTeam = null;
let periodesBilanPeriodId = null;
let periodesBilanOwner = null;
let periodesBilanCurrentMessage = '';

function periodesBilanSameTeam(a, b) {
    return String(a == null ? '' : a).trim().toLowerCase()
        === String(b == null ? '' : b).trim().toLowerCase();
}

function periodesBilanToday() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function periodesBilanStatus(period) {
    const today = periodesBilanToday();
    if (today < period.debut) return 'avenir';
    if (today >= period.fin) return 'terminee';
    return 'encours';
}

function periodesBilanDefaultId() {
    const today = periodesBilanToday();
    const current = PERIODES_SCOLAIRES.find(p => today >= p.debut && today < p.fin);
    if (current) return current.id;
    const past = PERIODES_SCOLAIRES.filter(p => p.fin <= today);
    return past.length ? past[past.length - 1].id : PERIODES_SCOLAIRES[0].id;
}

function periodesBilanPeriod() {
    return PERIODES_SCOLAIRES.find(p => p.id === periodesBilanPeriodId) || PERIODES_SCOLAIRES[0];
}

function periodesBilanShortDate(value) {
    const date = typeof parseCardMatchDate === 'function' ? parseCardMatchDate(value) : null;
    return date ? date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) : '--/--';
}

function periodesBilanRangeLabel(period) {
    return `${periodesBilanShortDate(period.debut)} → ${periodesBilanShortDate(period.fin)}`;
}

function periodesBilanMatches(period, teamKey) {
    return Object.values(state.matches || {}).filter(match => {
        if (!match || !match.date) return false;
        const date = String(match.date).slice(0, 10);
        if (date < period.debut || date >= period.fin) return false;
        if (teamKey && teamKey !== 'all' && !periodesBilanSameTeam(match.team, teamKey)) return false;
        return true;
    });
}

function periodesBilanPlayed(matches) {
    return (matches || [])
        .filter(isMatchPlayed)
        .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
}

function periodesBilanCoupeFact(teamKey) {
    const coupes = Object.values(state.matches || {})
        .filter(m => m && isMatchPlayed(m) && normalizeBilanType(m.type) === 'Coupe')
        .filter(m => teamKey === 'all' || periodesBilanSameTeam(m.team, teamKey))
        .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));

    const last = coupes[coupes.length - 1];
    if (!last) {
        return { state: 'none', label: '—', detail: 'Aucun match de coupe enregistré', round: '', wonOnPenalties: false };
    }

    const won = getMatchOutcome(last) === 'V';
    const round = String(last.cupRound || '').trim();
    const penalty = getPenaltyLabel(last);
    const detail = [
        getBilanTeamLabel(last.team),
        round,
        `${last.opponent || 'Adversaire'} ${last.scoreHome}-${last.scoreAway}${penalty ? ' (' + penalty + ')' : ''}`
    ].filter(Boolean).join(' · ');

    return {
        state: won ? 'ok' : 'out',
        label: won ? 'Toujours qualifiés' : 'Éliminés',
        detail,
        round,
        wonOnPenalties: won && hasPenalties(last)
    };
}

function periodesBilanFactsHTML(stats, played, teamKey) {
    const official = played.filter(m => normalizeBilanType(m.type) !== 'Amical');
    const officialStats = computeBilanStats(official);
    const coupe = periodesBilanCoupeFact(teamKey);

    const lossesTone = officialStats.losses === 0
        ? 'bg-emerald-50 text-emerald-700 border-emerald-100'
        : officialStats.losses === 1
            ? 'bg-amber-50 text-amber-700 border-amber-100'
            : 'bg-red-50 text-red-700 border-red-100';

    const coupeTone = coupe.state === 'ok'
        ? 'bg-emerald-50 text-emerald-700 border-emerald-100'
        : coupe.state === 'out'
            ? 'bg-slate-100 text-slate-500 border-slate-200'
            : 'bg-slate-100 text-slate-400 border-slate-200';

    return `
    <div class="card card-pad flex items-center justify-between gap-3">
        <div class="min-w-0">
            <p class="card-title"><i class="fa-solid fa-shield-halved text-sky-600" aria-hidden="true"></i>Défaites officielles</p>
            <p class="text-[11px] text-slate-500 mt-1">Championnat + coupe, hors amicaux</p>
        </div>
        <span class="shrink-0 px-3 py-1.5 rounded-xl text-sm font-extrabold border ${lossesTone}">${officialStats.losses}</span>
    </div>
    <div class="card card-pad flex items-center justify-between gap-3">
        <div class="min-w-0">
            <p class="card-title"><i class="fa-solid fa-shield-halved text-purple-600" aria-hidden="true"></i>Coupe</p>
            <p class="text-[11px] text-slate-500 mt-1 truncate">${escapeHtml(coupe.detail)}</p>
        </div>
        <span class="shrink-0 px-3 py-1.5 rounded-xl text-[11px] font-extrabold border ${coupeTone}">${escapeHtml(coupe.label)}</span>
    </div>`;
}

function periodesBilanMatchesHTML(played, showTeam) {
    if (!played.length) {
        return `<p class="p-6 text-center text-xs text-slate-400 italic">Aucun match joué sur cette période.</p>`;
    }

    return played.slice().reverse().map(match => {
        const scored = parseInt(match.scoreHome);
        const conceded = parseInt(match.scoreAway);
        const result = getMatchOutcome(match) || 'N';
        const style = BILAN_RESULT_STYLE[result];
        const dateValue = parseCardMatchDate(match.date);
        const dateLabel = dateValue ? formatCardDate(dateValue) : '--/--/----';
        const where = String(match.location || '').toLowerCase().startsWith('ext') ? 'extérieur' : 'domicile';
        const type = normalizeBilanType(match.type);
        const roundLabel = String(match.cupRound || '').trim();
        const penalty = getPenaltyLabel(match);

        return `<div class="flex items-center justify-between gap-2 px-3 py-2">
            <div class="flex items-center gap-2 min-w-0">
                <span class="w-6 h-6 shrink-0 rounded-lg ${style.soft} text-[10px] font-extrabold flex items-center justify-center">${result}</span>
                <div class="min-w-0">
                    <p class="font-bold text-xs text-slate-800 truncate">${escapeHtml(match.opponent || 'Adversaire')}</p>
                    <p class="text-[10px] text-slate-400">${dateLabel} · ${type}${roundLabel ? ' · ' + escapeHtml(roundLabel) : ''} · ${where}${showTeam ? ' · ' + escapeHtml(getBilanTeamLabel(match.team)) : ''}</p>
                </div>
            </div>
            <p class="shrink-0 text-right text-xs font-extrabold ${style.text}">${scored} - ${conceded}${penalty ? `<span class="block text-[9px] font-bold text-slate-400">${escapeHtml(penalty)}</span>` : ''}</p>
        </div>`;
    }).join('');
}

function periodesBilanMessage(period, teamLabel, played, teamKey) {
    const block = '```';
    const stats = computeBilanStats(played);
    const official = played.filter(m => normalizeBilanType(m.type) !== 'Amical');
    const officialStats = computeBilanStats(official);
    const coupe = periodesBilanCoupeFact(teamKey);
    const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

    const lines = [];
    lines.push(`🏆 *BILAN ${String(teamLabel).toUpperCase()} — ${period.label.toUpperCase()}* 🏆`);
    lines.push(`_${period.sousTitre} · ${periodesBilanRangeLabel(period)}_`);
    lines.push('');
    lines.push(`*${plural(stats.played, 'match')} joué${stats.played > 1 ? 's' : ''} : ${stats.wins} V · ${stats.draws} N · ${stats.losses} D*`);

    if (official.length && official.length !== stats.played) {
        lines.push(`Officiel : ${officialStats.played} matchs — ${officialStats.wins} V · ${officialStats.draws} N · ${officialStats.losses} D`);
    }
    if (officialStats.played && officialStats.losses === 0) {
        lines.push('💪 Aucune défaite officielle sur la période');
    } else if (officialStats.losses === 1) {
        lines.push('💪 Une seule défaite officielle sur la période');
    }
    if (coupe.state === 'ok') lines.push(`🏆 Toujours en Coupe${coupe.round ? ' · ' + coupe.round : ''}`);
    if (coupe.wonOnPenalties) lines.push(`🎯 ${coupe.round || 'Tour de coupe'} remporté aux tirs au but`);

    if (played.length) {
        const rows = played.map(match => {
            const scored = parseInt(match.scoreHome);
            const conceded = parseInt(match.scoreAway);
            const outcome = getMatchOutcome(match);
            const emoji = outcome === 'V' ? '✅' : outcome === 'N' ? '🤝' : '❌';
            const round = String(match.cupRound || '').trim().replace(' de finale', '');
            const penalty = getPenaltyLabel(match);
            return [
                periodesBilanShortDate(match.date),
                normalizeBilanType(match.type) + (round ? ' ' + round : ''),
                String(match.opponent || 'Adversaire').trim().slice(0, 22),
                `${scored}-${conceded}${penalty ? ' (' + penalty + ')' : ''} ${emoji}`
            ];
        });
        const head = ['DATE', 'COMPÉTITION', 'ADVERSAIRE', 'SCORE'];
        const widths = head.map((label, i) =>
            Math.max(label.length, ...rows.map(row => row[i].length))
        );
        const formatRow = row => row.map((cell, i) => cell.padEnd(widths[i])).join('  ').trimEnd();

        lines.push('');
        lines.push(block);
        lines.push(formatRow(head));
        rows.forEach(row => lines.push(formatRow(row)));
        lines.push(block);
        lines.push('');
        lines.push(`⚽ ${stats.goalsFor} marqués · 🥅 ${stats.goalsAgainst} encaissés · ${formatDiff(stats.diff)}`);
    }

    const byType = {};
    played.forEach(match => {
        const key = normalizeBilanType(match.type);
        (byType[key] = byType[key] || []).push(match);
    });
    const summary = ['Championnat', 'Coupe', 'Amical']
        .filter(type => byType[type] && byType[type].length)
        .map(type => {
            const s = computeBilanStats(byType[type]);
            return `• ${type} : ${s.wins} V · ${s.draws} N · ${s.losses} D`;
        });
    if (summary.length > 1) {
        lines.push('');
        summary.forEach(line => lines.push(line));
    }

    lines.push('');
    lines.push('Allez Rangueil 🔵⚪');

    return lines.join('\n');
}

function setPeriodesBilanTeam(teamKey) {
    periodesBilanTeam = teamKey;
    renderPeriodesBilans();
}

function setPeriodesBilanPeriod(periodId) {
    periodesBilanPeriodId = periodId;
    renderPeriodesBilans();
}

function fallbackCopyTextarea(textarea, done) {
    if (!textarea) return;
    textarea.focus();
    textarea.select();
    try {
        document.execCommand('copy');
        done();
    } catch (error) {
        if (typeof showToast === 'function') {
            showToast('Copie impossible : sélectionne le texte à la main.', 'error');
        }
    }
}

function copyPeriodesWhatsApp() {
    const textarea = document.getElementById('bilans-whatsapp-text');
    const text = periodesBilanCurrentMessage || (textarea ? textarea.value : '');
    if (!text) return;

    const done = () => {
        if (typeof showToast === 'function') showToast('Message copié ! Colle-le dans WhatsApp.');
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopyTextarea(textarea, done));
    } else {
        fallbackCopyTextarea(textarea, done);
    }
}

function renderPeriodesBilans() {
    const role = window.currentUserRole || 'public';
    const owner = `${role}|${window.currentUserTeam || 'all'}`;

    // Changement de compte : on repart de l'équipe et de la période du moment
    if (periodesBilanOwner !== owner) {
        periodesBilanOwner = owner;
        periodesBilanTeam = null;
        periodesBilanPeriodId = null;
    }

    const teamOptions = getBilanTeamOptions();

    let teamKey = periodesBilanTeam;
    if (role === 'coach') {
        const own = teamOptions.find(t => periodesBilanSameTeam(t, window.currentUserTeam));
        teamKey = own || window.currentUserTeam || 'all';
    } else if (!teamKey) {
        teamKey = getDefaultBilanTeam();
    }
    if (teamKey !== 'all' && !teamOptions.includes(teamKey)) teamKey = 'all';
    periodesBilanTeam = teamKey;

    if (!periodesBilanPeriodId || !PERIODES_SCOLAIRES.some(p => p.id === periodesBilanPeriodId)) {
        periodesBilanPeriodId = periodesBilanDefaultId();
    }

    const period = periodesBilanPeriod();
    const status = periodesBilanStatus(period);
    const teamLabel = teamKey === 'all' ? 'Toutes équipes' : getBilanTeamLabel(teamKey);

    // Filtre équipe (un coach ne voit que la sienne)
    const filterEl = document.getElementById('bilans-team-filter');
    if (filterEl) {
        if (role === 'coach') {
            filterEl.innerHTML = '';
        } else {
            const options = [{ key: 'all', label: 'Toutes' }]
                .concat(teamOptions.map(t => ({ key: t, label: getBilanTeamLabel(t) })));
            filterEl.innerHTML = options.map(option => {
                const active = teamKey === option.key;
                return `<button type="button" onclick="setPeriodesBilanTeam('${escapeHtml(option.key)}')" class="px-3 py-1.5 rounded-lg border text-xs font-bold transition ${active ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 active:bg-slate-100'}">${escapeHtml(option.label)}</button>`;
            }).join('');
        }
    }

    // Filtre période (vacances scolaires)
    const periodEl = document.getElementById('bilans-period-filter');
    if (periodEl) {
        periodEl.innerHTML = PERIODES_SCOLAIRES.map(item => {
            const active = item.id === period.id;
            const stateLabel = periodesBilanStatus(item) === 'encours'
                ? 'En cours'
                : periodesBilanStatus(item) === 'avenir' ? 'À venir' : 'Terminée';
            const count = periodesBilanPlayed(periodesBilanMatches(item, teamKey)).length;

            return `<button type="button" onclick="setPeriodesBilanPeriod('${item.id}')" class="shrink-0 px-3 py-2 rounded-xl border text-left transition ${active ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 active:bg-slate-100'}">
                <span class="block text-xs font-extrabold">${item.label}</span>
                <span class="block text-[10px] font-semibold opacity-70">${periodesBilanRangeLabel(item)} · ${count} match${count > 1 ? 's' : ''}</span>
                <span class="block text-[9px] font-extrabold uppercase tracking-wide opacity-60">${stateLabel}</span>
            </button>`;
        }).join('');
    }

    const subtitleEl = document.getElementById('bilans-period-subtitle');
    if (subtitleEl) {
        const statusLabel = status === 'encours' ? 'Période en cours' : status === 'avenir' ? 'Période à venir' : 'Période terminée';
        subtitleEl.textContent = `${period.label} · ${period.sousTitre} · ${periodesBilanRangeLabel(period)} — ${statusLabel}`;
    }

    const scoped = periodesBilanMatches(period, teamKey);
    const played = periodesBilanPlayed(scoped);
    const stats = computeBilanStats(scoped);

    const heroEl = document.getElementById('bilans-hero');
    if (heroEl) {
        heroEl.innerHTML = renderBilanGlobal(stats, `${teamLabel} · ${period.label}`);
    }

    const factsEl = document.getElementById('bilans-facts');
    if (factsEl) {
        factsEl.innerHTML = periodesBilanFactsHTML(stats, played, teamKey);
    }

    const competitionsEl = document.getElementById('bilans-competitions');
    if (competitionsEl) {
        const byType = {};
        scoped.forEach(match => {
            const key = normalizeBilanType(match.type);
            (byType[key] = byType[key] || []).push(match);
        });

        const types = BILAN_COMPETITIONS.concat('Autre').filter(t => byType[t] && byType[t].length);
        competitionsEl.innerHTML = types.length
            ? types.map(t => renderBilanCompetitionCard(t, computeBilanStats(byType[t]), byType[t].length)).join('')
            : `<div class="bg-white rounded-xl card-shadow border border-slate-100 p-4 text-center text-xs text-slate-400 italic">Aucun match sur cette période pour cette équipe.</div>`;
    }

    const countEl = document.getElementById('bilans-matches-count');
    if (countEl) countEl.textContent = String(played.length);

    const matchesEl = document.getElementById('bilans-matches');
    if (matchesEl) {
        matchesEl.innerHTML = periodesBilanMatchesHTML(played, teamKey === 'all');
    }

    periodesBilanCurrentMessage = periodesBilanMessage(period, teamLabel, played, teamKey);
    const textarea = document.getElementById('bilans-whatsapp-text');
    if (textarea) textarea.value = periodesBilanCurrentMessage;
}

window.renderPeriodesBilans = renderPeriodesBilans;
window.setPeriodesBilanTeam = setPeriodesBilanTeam;
window.setPeriodesBilanPeriod = setPeriodesBilanPeriod;
window.copyPeriodesWhatsApp = copyPeriodesWhatsApp;
