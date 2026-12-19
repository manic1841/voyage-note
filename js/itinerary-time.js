function toYMD(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function parseTripRange(dates) {
    const matches = [...String(dates || '').matchAll(/(\d{4})\/(\d{1,2})\/(\d{1,2})/g)];
    if (matches.length < 1) return null;
    const make = m => `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
    return {
        start: make(matches[0]),
        end: matches[1] ? make(matches[1]) : make(matches[0])
    };
}

function getDayDate(day, trip) {
    if (day.date) return day.date;
    const range = parseTripRange(trip.dates);
    if (!range) return '';
    const m = String(day.day || '').match(/\((\d{1,2})\/(\d{1,2})\)/);
    if (!m) return '';
    const startYear = Number(range.start.slice(0, 4));
    const startMonth = Number(range.start.slice(5, 7));
    const month = Number(m[1]);
    const year = month < startMonth ? startYear + 1 : startYear;
    return `${year}-${String(month).padStart(2, '0')}-${String(Number(m[2])).padStart(2, '0')}`;
}

function getValidDayDate(day, trip) {
    const date = String(getDayDate(day, trip)).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!date) return null;
    const year = Number(date[1]);
    const month = Number(date[2]) - 1;
    const dayOfMonth = Number(date[3]);
    const base = new Date(year, month, dayOfMonth);
    return base.getFullYear() === year && base.getMonth() === month && base.getDate() === dayOfMonth ? base : null;
}

function getDayStatus(day, trip, now = new Date()) {
    const date = getValidDayDate(day, trip);
    if (!date) return 'unknown';
    const dayKey = toYMD(date);
    const todayKey = toYMD(now);
    return dayKey === todayKey ? 'today' : dayKey < todayKey ? 'past' : 'future';
}

function getTimeStatus(day, item, trip, now = new Date()) {
    const base = getValidDayDate(day, trip);
    const time = String(item.time || '').trim().match(
        /^(\d{1,2}):(\d{2})(?:\s*(?:-|–|—|~|～|至)\s*(\d{1,2}):(\d{2})(?:\s*[（(]\s*\+1\s*[）)])?)?$/
    );
    if (!base || !time) return 'unknown';

    const makeTime = (hour, minute, nextDay = false) => {
        hour = Number(hour);
        minute = Number(minute);
        if (hour > 23 || minute > 59) return null;
        const target = new Date(base);
        if (nextDay) target.setDate(target.getDate() + 1);
        target.setHours(hour, minute, 0, 0);
        return target.getHours() === hour && target.getMinutes() === minute ? target : null;
    };

    const start = makeTime(time[1], time[2]);
    if (!start) return 'unknown';
    if (!time[3]) return now < start ? 'upcoming' : 'started';

    const end = makeTime(time[3], time[4], /[（(]\s*\+1\s*[）)]$/.test(time[0]));
    if (!end || end <= start) return 'unknown';
    if (now < start) return 'upcoming';
    if (now < end) return 'current';
    return 'ended';
}
