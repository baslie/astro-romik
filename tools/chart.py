"""Calculate the chart locally. Input JSON and output belong outside the checkout."""
import argparse
import json
from datetime import datetime, timezone, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo
import swisseph as swe

SIGNS = 'Овен Телец Близнецы Рак Лев Дева Весы Скорпион Стрелец Козерог Водолей Рыбы'.split()
NAKS = ('Ашвини Бхарани Криттика Рохини Мригашира Ардра Пунарвасу Пушья Ашлеша Магха '
        'Пурва-Пхалгуни Уттара-Пхалгуни Хаста Читра Свати Вишакха Анурадха Джйештха Мула '
        'Пурва-Ашадха Уттара-Ашадха Шравана Дхаништха Шатабхиша Пурва-Бхадрапада Уттара-Бхадрапада Ревати').split()
NAMES = 'Солнце Луна Меркурий Венера Марс Юпитер Сатурн'.split()
LORDS = 'Кету Венера Солнце Луна Марс Раху Юпитер Сатурн Меркурий'.split()
YEARS = dict(zip(LORDS, [7,20,6,10,7,18,16,19,17]))


def birth_utc(profile):
    tz = ZoneInfo(profile['timezone'])
    wall = datetime.strptime(profile['birthDate']+' '+profile['birthTime'], '%Y-%m-%d %H:%M')
    choices = [wall.replace(tzinfo=tz, fold=i).astimezone(timezone.utc) for i in [0,1]]
    if any(d.astimezone(tz).replace(tzinfo=None) != wall for d in choices):
        raise ValueError('Несуществующее местное время. Проверьте переход часов.')
    if choices[0] != choices[1] and 'fold' not in profile:
        raise ValueError('Время повторялось. Уточните, какое вхождение, fold=0 или 1.')
    return choices[profile.get('fold', 0)]


def jd(t):
    return swe.utc_to_jd(t.year, t.month, t.day, t.hour, t.minute, t.second)[1]


def longitude(ut, planet):
    result, flags = swe.calc_ut(ut, planet, swe.FLG_SWIEPH | swe.FLG_SIDEREAL | swe.FLG_SPEED)
    if not flags & swe.FLG_SWIEPH:
        raise RuntimeError('Swiss Ephemeris data missing. Check the directory and date range.')
    return result[0]


def placement(x, rising):
    sign = int(x // 30)
    nak = int(x * 3 / 40)
    return dict(longitude=round(x, 8), sign=SIGNS[sign], house=(sign-int(rising//30))%12+1,
                nakshatra=NAKS[nak], pada=int(x*3/10)%4+1, nakLord=LORDS[nak%9],
                D9=SIGNS[int(x*9//30)%12],
                D10=SIGNS[(sign + 8*(sign%2) + int(x%30//3))%12])


def periods(start, duration, first):
    k = LORDS.index(first)
    for lord in LORDS[k:] + LORDS[:k]:
        end = start + duration * YEARS[lord] / 120
        yield lord, start, end
        start = end


def vimshottari(birth, moon, reference):
    nak = moon * 3 / 40
    first = LORDS[int(nak)%9]
    year = timedelta(days=365.25)
    start = birth - year * (nak%1 * YEARS[first])
    if not birth.date() <= reference.date() or reference >= start + 120*year:
        raise ValueError('Reference date outside the first Vimshottari sequence')
    def rows(t, length, lord, depth):
        result = []
        for name, a, b in periods(t, length, lord):
            if b <= birth:
                continue
            row = dict(lord=name, start=a.date().isoformat(), end=b.date().isoformat())
            if depth and a <= reference < b:
                row['subperiods'] = rows(a, b-a, name, depth-1)
            result.append(row)
        return result
    return rows(start, 120*year, first, 2)


def chart(profile, shift=0):
    birth = birth_utc(profile)+timedelta(minutes=shift)
    ut = jd(birth)
    rising = swe.houses_ex(ut, profile['latitude'], profile['longitude'], b'W', swe.FLG_SIDEREAL)[1][0]
    points = {'Лагна': rising, **{name: longitude(ut,i) for i,name in enumerate(NAMES)}}
    points['Раху'] = longitude(ut, swe.MEAN_NODE)
    points['Кету'] = (points['Раху']+180)%360
    reference = datetime.fromisoformat(profile['date']).replace(tzinfo=timezone.utc, hour=12)
    return dict(utc=birth.isoformat(), version=swe.version,
                positions={n:placement(x,rising) for n,x in points.items()},
                periods=vimshottari(birth,points['Луна'],reference))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('profile', type=Path)
    parser.add_argument('ephemeris', type=Path)
    args = parser.parse_args()
    swe.set_ephe_path(str(args.ephemeris.resolve()))
    swe.set_sid_mode(swe.SIDM_LAHIRI)
    profile = json.loads(args.profile.read_text(encoding='utf-8'))
    result = {shift:chart(profile,shift) for shift in (0,-5,5,-10,10)}
    print(json.dumps(result, indent=2, ensure_ascii=False))
